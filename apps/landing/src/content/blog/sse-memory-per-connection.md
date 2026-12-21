---

title: "Idle SSE connections aren't free: memory is the real limit"
description: "We load-tested tinypush's Server-Sent Events stream to 40,000 connections in Node.js and in a Rust rewrite. CPU stayed near zero. Memory set the ceiling."
pubDate: 2026-12-15
category: "Engineering"
tags: ["sse", "performance", "node", "rust"]
author: "tinypush team"
image: "/blog/sse-memory-per-connection.jpg"
pinned: false
---

A notification stream is mostly silence. A user opens your app, the browser holds one HTTP connection to `/v1/inbox/stream`, and for most of the next hour nothing happens except a heartbeat every 15 seconds. That makes it easy to assume idle connections cost almost nothing.

They don't. Every open connection holds a socket, buffers, a timer and some bookkeeping in your process, and it holds them for as long as the tab stays open. We load-tested our stream to find out where the limit actually is. CPU was never the problem. **Memory was.**

This post covers how the stream code evolved, what we measured, and what we're changing.

## Where we started: one Node process, one Map

The first version of the realtime layer shipped with [the core of tinypush](/blog/introducing-tinypush) and has barely changed since. It has three parts:

1. **Postgres `LISTEN/NOTIFY` carries events between processes.** When the worker stores a notification, it publishes an event with only ids in it. NOTIFY payloads are capped at 8,000 bytes, and the database row stays the source of truth.
2. **Each API process keeps a registry of its own connections**, a `Map` from `(project, user)` to a `Set` of open streams. One user can have many: a tab, another tab, a phone.
3. **When an event arrives, the process looks up the user's local connections**, loads the data once and writes it to each of them. Events for users connected elsewhere are ignored.

![The worker stores a notification and publishes its id with Postgres NOTIFY. Each API process receives it and writes to its own open streams.](/blog/sse-architecture.svg)

Opening a stream is little more than writing headers and starting a heartbeat:

```ts
res.writeHead(200, {
	"Content-Type": "text/event-stream; charset=utf-8",
	"Cache-Control": "no-cache, no-transform",
	"X-Accel-Buffering": "no", // nginx: don't buffer the stream
});
res.write(`retry: ${retryMs}\n\n`);

const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);
```

There's no Redis and no separate pub/sub service. For an early product that's the right trade. You can read the reasoning in [Store first, push second](/blog/introducing-tinypush), and the client side in [Building a real-time notification inbox in React](/blog/react-notification-inbox-sse).

## What grew on top of it

The stream picked up features without picking up much code:

- **Catch-up on reconnect.** Each notification event carries an `id`. When the browser reconnects, it sends `Last-Event-ID`, and the server replays anything missed. The client deduplicates by id.
- **One connection per browser.** The [`@tinypush/js`](/docs/sdk/js) client elects one leader tab to hold the stream and share events with the others. Ten open tabs cost the server one connection, not ten.
- **Broadcasts.** A [broadcast](/docs/sending#broadcasting-to-everyone) is a single event for a whole project. It carries the content itself, so each process pushes it to _its own_ connected users without a single query, however many users that is.

The last two changes cut the number of connections and queries. Neither changed what each connection costs to keep open. So we measured that.

## The test

We wrote a small load generator in Rust. It opens idle SSE connections in batches across four loopback addresses (to avoid running out of source ports), holds them, and reports how many are open. The server under test does what production does: it registers each stream in a map, writes the `retry:` line and sends a heartbeat every 15 seconds.

We ran the same load against two servers:

- **Node.js 22:** Express with the same `openSse` logic and connection map as the API.
- **Rust:** an experimental [axum](https://github.com/tokio-rs/axum) and tokio rewrite of just the stream. It keeps a map of user to connection id to an `mpsc` sender, and each stream reads from a 32-slot channel.

Both ran on one x86 machine over loopback, with idle streams only. For Rust, we also capped the process with a systemd cgroup to mimic our target box, a `t4g.micro` with 1 GB of RAM and 2 burstable vCPUs.

## The results

|                               | Node.js (Express)         | Rust (axum)                                 |
| ----------------------------- | ------------------------- | ------------------------------------------- |
| 20,000 connections            | ~330 MB RSS               | ~330 MB RSS                                 |
| 40,000 connections            | ~600 MB RSS (677 MB peak) | ~655 MB RSS                                 |
| Per connection                | ~14 KB                    | ~16 KB                                      |
| CPU to open and hold 40,000   | ~29 s                     | ~4.9 s                                      |
| Ramp to 100,000 in a 1 GB cap | not run                   | killed for running out of memory at ~57,000 |

Two things stand out.

![Memory against open connections. Both lines rise steadily; Rust hits the 1 GB cap at about 57,000 connections. The t4g.micro budget is 15,000 to 20,000.](/blog/sse-memory-chart.svg)

**Idle CPU is close to zero in both.** A heartbeat every 15 seconds to 40,000 sockets is about 2,700 tiny writes a second. That's nothing for either runtime. Even at the `t4g.micro`'s baseline CPU (20% of two vCPUs), Rust held 20,000 connections without a single failure. CPU was only throttled while connections were opening.

**Memory grows in a straight line, and it is what runs out first.** At 14–16 KB per connection, 1 GB is gone somewhere past 57,000 connections. Kernel socket buffers add another 4 KB or so per connection on top of what the process reports. On our real box, Node, the worker, Postgres and Caddy already use most of that gigabyte. That leaves about 300–400 MB for streams, or **roughly 15,000–20,000 concurrent connections**.

We expected the Rust version to use much less memory per connection. It didn't. Most of the cost isn't the language. It's the socket, the HTTP machinery around it, and the read and write buffers each connection keeps. Rust's advantage showed up elsewhere: **about six times less CPU** to open and hold the same connections, and no garbage collector. In Node, about two thirds of that memory was JavaScript heap. After all 20,000 connections closed, the process still held 366 MB because the heap hadn't shrunk yet. That matters on a small box, where a reconnect storm after a deploy briefly needs the old memory and the new memory at the same time.

![CPU time to open and hold 40,000 connections: 29 seconds in Node.js, 4.9 seconds in Rust.](/blog/sse-cpu-chart.svg)

## Why memory, not connections, is the number to watch

When people ask how many SSE connections one server can handle, the honest answer is: as many as fit in memory. That changes how you scale:

- **Size boxes by RAM, not cores.** A `t4g.small` (2 GB) holds roughly 60,000–80,000 idle streams, three to four times the `t4g.micro`, for about twice the price.
- **Cut connections before you optimize them.** Leader election in the client turns ten tabs into one connection. That reduces memory far more than tuning buffers.
- **Plan for reconnect storms.** After a restart, every client reconnects at once. Spreading reconnects out with a randomized `retry:` delay matters more than steady-state numbers.
- **Cap and recycle.** Limiting connections per user, and closing streams after a few hours so clients reconnect with fresh tokens, keeps memory bounded and lets load rebalance across processes.

## What's next

The Rust stream server is still an experiment. It will only ship if it beats Node in production, not on a laptop. The plan:

1. **Load-test on a real `t4g.micro`:** ARM, a real network, TLS, and Caddy in front.
2. **Cut per-connection memory** with smaller HTTP buffers and smaller channels.
3. **Add jittered reconnects** and a per-user connection limit to both servers.
4. **Expose open connections and memory per process** in the dashboard's system health page, so the limit shows up on a graph before it shows up as an out-of-memory kill.

If you're building on tinypush, none of this changes your code. The stream stays plain [Server-Sent Events](/docs/concepts#delivery), and the SDKs keep handling reconnects and catch-up for you. To try it, start with the [quickstart](/docs/quickstart).
