import { type FormEvent, useEffect, useState } from "react";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { Dialog } from "../../../components/ui/index.ts";
import { useCreateProject } from "../hooks/useProjects.ts";

interface CreateProjectDialogProps {
	open: boolean;
	onClose: () => void;
}

const SUGGESTED_NAMES = ["production", "staging", "development"] as const;

export function CreateProjectDialog({
	open,
	onClose,
}: CreateProjectDialogProps) {
	const [name, setName] = useState("");
	const create = useCreateProject();

	useEffect(() => {
		if (!open) {
			setName("");
			create.reset();
		}
	}, [open, create.reset]);

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return;
		create.mutate(trimmed, {
			onSuccess: () => onClose(),
		});
	}

	return (
		<Dialog
			open={open}
			onClose={onClose}
			title="Create project"
			description="Each project isolates its own API keys, end-user SSE streams, and notification history."
		>
			<form
				onSubmit={handleSubmit}
				style={{ display: "flex", flexDirection: "column", gap: 14 }}
			>
				<label className="tp-field">
					<span className="tp-label">Project name</span>
					<input
						className="tp-input"
						name="name"
						placeholder="e.g. production"
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						maxLength={100}
						autoFocus
					/>
				</label>

				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 6,
						flexWrap: "wrap",
					}}
				>
					<span className="tp-label" style={{ marginRight: 2 }}>
						Quick fill:
					</span>
					{SUGGESTED_NAMES.map((preset) => (
						<button
							key={preset}
							type="button"
							className="tp-btn tp-btn-secondary tp-btn-sm"
							onClick={() => setName(preset)}
						>
							{preset}
						</button>
					))}
				</div>

				<ErrorBanner error={create.error} />

				<div className="tp-dialog-foot">
					<button
						type="button"
						className="tp-btn tp-btn-secondary"
						onClick={onClose}
						disabled={create.isPending}
					>
						Cancel
					</button>
					<button
						type="submit"
						className="tp-btn tp-btn-accent"
						disabled={!name.trim() || create.isPending}
					>
						{create.isPending ? "Creating..." : "Create project"}
					</button>
				</div>
			</form>
		</Dialog>
	);
}
