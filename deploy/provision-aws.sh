#!/usr/bin/env bash
# Creates the AWS side of DEPLOY.md §1 with the AWS CLI. Safe to re-run: every
# resource is looked up by name/tag first and reused if it exists.
#
#   npm run provision:aws              # create everything, write deploy/.deploy.env
#   npm run provision:aws -- ssh-ip    # only re-point SSH (port 22) at your current IP
#
# Creates: SSH key pair, security group (22 from your IP, 80/443 from Cloudflare
# only), private S3 backup bucket (30-day expiry), IAM role + instance profile
# (s3:PutObject on the bucket), Ubuntu 24.04 instance (gp3, encrypted, IMDSv2),
# Elastic IP, and daily EBS snapshots via Data Lifecycle Manager (3 kept).
#
# Override with env vars: AWS_PROFILE, AWS_REGION, INSTANCE_TYPE, ARCH, DISK_GB.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

NAME=tinypush
REGION="${AWS_REGION:-$(aws configure get region || true)}"
: "${REGION:?set AWS_REGION or run: aws configure set region <region>}"
export AWS_REGION="$REGION" AWS_PAGER=""
INSTANCE_TYPE="${INSTANCE_TYPE:-t4g.micro}"
ARCH="${ARCH:-$([[ $INSTANCE_TYPE == *g.* ]] && echo arm64 || echo amd64)}"
DISK_GB="${DISK_GB:-20}"
KEY_FILE="$HOME/.ssh/$NAME-deploy"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="$NAME-backups-$ACCOUNT-$REGION"
TAGS="ResourceType=%s,Tags=[{Key=Name,Value=$NAME},{Key=App,Value=$NAME}]"

log() { printf '==> %s\n' "$*"; }
none() { [[ -z $1 || $1 == None ]]; }

my_ip() { curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]'; }

sg_id() {
	aws ec2 describe-security-groups --filters "Name=group-name,Values=$NAME-api" \
		--query 'SecurityGroups[0].GroupId' --output text
}

# Replace every port-22 rule with one for the current IP.
set_ssh_ip() {
	local sg=$1 ip
	ip=$(my_ip)
	local old
	old=$(aws ec2 describe-security-group-rules --filters "Name=group-id,Values=$sg" \
		--query 'SecurityGroupRules[?FromPort==`22` && !IsEgress].SecurityGroupRuleId' --output text)
	none "$old" || aws ec2 revoke-security-group-ingress --group-id "$sg" --security-group-rule-ids $old >/dev/null
	aws ec2 authorize-security-group-ingress --group-id "$sg" \
		--ip-permissions "IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=$ip/32,Description=ssh}]" >/dev/null
	log "SSH allowed from $ip/32 only"
}

if [[ ${1:-} == ssh-ip ]]; then
	set_ssh_ip "$(sg_id)"
	exit 0
fi

log "account $ACCOUNT, region $REGION, $INSTANCE_TYPE ($ARCH)"

# --- key pair --------------------------------------------------------------
if ! aws ec2 describe-key-pairs --key-names "$NAME-deploy" >/dev/null 2>&1; then
	[[ -f $KEY_FILE ]] || ssh-keygen -t ed25519 -N '' -C "$NAME-deploy" -f "$KEY_FILE" >/dev/null
	aws ec2 import-key-pair --key-name "$NAME-deploy" \
		--public-key-material "fileb://$KEY_FILE.pub" >/dev/null
	log "imported key pair $NAME-deploy ($KEY_FILE)"
fi

# --- security group --------------------------------------------------------
VPC=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
none "$VPC" && { echo "no default VPC in $REGION" >&2; exit 1; }
SG=$(sg_id)
if none "$SG"; then
	SG=$(aws ec2 create-security-group --group-name "$NAME-api" --vpc-id "$VPC" \
		--description "tinypush API: 80/443 from Cloudflare, 22 from admin" \
		--tag-specifications "$(printf "$TAGS" security-group)" --query GroupId --output text)
	log "created security group $SG"
fi
set_ssh_ip "$SG"

# 80/443 from Cloudflare only; the API trusts CF-Connecting-IP.
CF_V4=$(curl -fsS https://www.cloudflare.com/ips-v4)
CF_V6=$(curl -fsS https://www.cloudflare.com/ips-v6)
for port in 80 443; do
	v4=$(printf '{CidrIp=%s,Description=cloudflare},' $CF_V4)
	v6=$(printf '{CidrIpv6=%s,Description=cloudflare},' $CF_V6)
	aws ec2 authorize-security-group-ingress --group-id "$SG" --ip-permissions \
		"IpProtocol=tcp,FromPort=$port,ToPort=$port,IpRanges=[${v4%,}],Ipv6Ranges=[${v6%,}]" \
		>/dev/null 2>&1 || true # already present
done
log "80/443 open to Cloudflare ranges only"

# --- S3 backup bucket ------------------------------------------------------
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
	if [[ $REGION == us-east-1 ]]; then
		aws s3api create-bucket --bucket "$BUCKET" >/dev/null
	else
		aws s3api create-bucket --bucket "$BUCKET" \
			--create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
	fi
	aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
		BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
	aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" --lifecycle-configuration \
		'{"Rules":[{"ID":"expire-30d","Status":"Enabled","Filter":{},"Expiration":{"Days":30}}]}'
	log "created bucket s3://$BUCKET (private, 30-day expiry)"
fi

# --- IAM role for the instance (backups) -----------------------------------
if ! aws iam get-role --role-name "$NAME-ec2" >/dev/null 2>&1; then
	aws iam create-role --role-name "$NAME-ec2" --assume-role-policy-document \
		'{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
	log "created IAM role $NAME-ec2"
fi
aws iam put-role-policy --role-name "$NAME-ec2" --policy-name s3-backup --policy-document \
	"{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"s3:PutObject\",\"Resource\":\"arn:aws:s3:::$BUCKET/*\"}]}"
if ! aws iam get-instance-profile --instance-profile-name "$NAME-ec2" >/dev/null 2>&1; then
	aws iam create-instance-profile --instance-profile-name "$NAME-ec2" >/dev/null
	aws iam add-role-to-instance-profile --instance-profile-name "$NAME-ec2" --role-name "$NAME-ec2"
	sleep 10 # new instance profiles take a moment before run-instances accepts them
fi

# --- instance --------------------------------------------------------------
INSTANCE=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" \
	"Name=instance-state-name,Values=pending,running,stopping,stopped" \
	--query 'Reservations[0].Instances[0].InstanceId' --output text)
if none "$INSTANCE"; then
	AMI=$(aws ssm get-parameter --query Parameter.Value --output text --name \
		"/aws/service/canonical/ubuntu/server/24.04/stable/current/$ARCH/hvm/ebs-gp3/ami-id")
	INSTANCE=$(aws ec2 run-instances --image-id "$AMI" --instance-type "$INSTANCE_TYPE" \
		--key-name "$NAME-deploy" --security-group-ids "$SG" \
		--iam-instance-profile "Name=$NAME-ec2" \
		--metadata-options HttpTokens=required,HttpEndpoint=enabled \
		--block-device-mappings "DeviceName=/dev/sda1,Ebs={VolumeSize=$DISK_GB,VolumeType=gp3,Encrypted=true,DeleteOnTermination=false}" \
		--tag-specifications "$(printf "$TAGS" instance)" "$(printf "$TAGS" volume)" \
		--query 'Instances[0].InstanceId' --output text)
	log "launched $INSTANCE ($AMI), waiting until running"
	aws ec2 wait instance-running --instance-ids "$INSTANCE"
	# Stop/terminate by accident shouldn't take the database with it.
	aws ec2 modify-instance-attribute --instance-id "$INSTANCE" --disable-api-termination
fi

# --- Elastic IP ------------------------------------------------------------
ALLOC=$(aws ec2 describe-addresses --filters "Name=tag:Name,Values=$NAME" \
	--query 'Addresses[0].AllocationId' --output text)
if none "$ALLOC"; then
	ALLOC=$(aws ec2 allocate-address --domain vpc \
		--tag-specifications "$(printf "$TAGS" elastic-ip)" --query AllocationId --output text)
fi
aws ec2 associate-address --allocation-id "$ALLOC" --instance-id "$INSTANCE" >/dev/null
IP=$(aws ec2 describe-addresses --allocation-ids "$ALLOC" --query 'Addresses[0].PublicIp' --output text)
log "Elastic IP $IP -> $INSTANCE"

# --- daily EBS snapshots ---------------------------------------------------
if none "$(aws dlm get-lifecycle-policies --target-tags "App=$NAME" --query 'Policies[0].PolicyId' --output text 2>/dev/null)"; then
	DLM_ROLE=$(aws iam get-role --role-name AWSDataLifecycleManagerDefaultRole \
		--query Role.Arn --output text 2>/dev/null || true)
	if none "$DLM_ROLE"; then
		aws dlm create-default-role >/dev/null
		DLM_ROLE=$(aws iam get-role --role-name AWSDataLifecycleManagerDefaultRole --query Role.Arn --output text)
		sleep 10
	fi
	aws dlm create-lifecycle-policy --execution-role-arn "$DLM_ROLE" --state ENABLED \
		--description "$NAME daily EBS snapshots" --policy-details \
		"{\"ResourceTypes\":[\"VOLUME\"],\"TargetTags\":[{\"Key\":\"App\",\"Value\":\"$NAME\"}],\"Schedules\":[{\"Name\":\"daily\",\"CopyTags\":true,\"CreateRule\":{\"Interval\":24,\"IntervalUnit\":\"HOURS\",\"Times\":[\"04:00\"]},\"RetainRule\":{\"Count\":3}}]}" >/dev/null
	log "daily EBS snapshots at 04:00 UTC, 3 kept"
fi

# --- local deploy config ---------------------------------------------------
cat >"$ROOT/deploy/.deploy.env" <<EOF
DEPLOY_HOST=ubuntu@$IP
DEPLOY_SSH_KEY=$KEY_FILE
EOF
log "wrote deploy/.deploy.env"

log "waiting for SSH"
for _ in $(seq 30); do
	ssh -i "$KEY_FILE" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=5 \
		"ubuntu@$IP" true 2>/dev/null && break
	sleep 5
done

cat <<EOF

Done. Next:
  1. npm run deploy:server            # installs Node, Postgres 18, Caddy; prints the DB password
  2. ssh -i $KEY_FILE ubuntu@$IP
     sudo nano /opt/tinypush/.env     # DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY, VAPID_SUBJECT
                                      # BACKUP_S3_URI=s3://$BUCKET
  3. Cloudflare: A record api -> $IP (proxied), SSL mode Full (strict)
  4. npm run deploy:api
  5. on the server: sudo crontab -e   # nightly backup line from DEPLOY.md
EOF
