#!/usr/bin/env bash
# Provision the CapiTurtle production VM (Ubuntu Server LTS).
#
# Idempotent: safe to run again after a change or a partial failure.
# See infra/README.md for the full procedure.
#
# Usage (on the VM, from the admin account created during the Ubuntu install):
#   sudo bash provision.sh
#
# Environment variables:
#   DEPLOY_USER     Non-root user that runs the stack (default: deploy).
#   SSH_PUBLIC_KEY  Public key(s) allowed for DEPLOY_USER. Defaults to the
#                   authorized_keys of the admin account that called sudo.
#   SWAP_SIZE       Swap file created when the VM has no swap (default: 2G).
#   REBOOT_TIME     Time of the automatic reboot after security updates
#                   (default: 04:30, VM timezone).

set -Eeuo pipefail

DEPLOY_USER="${DEPLOY_USER:-deploy}"
SSH_PUBLIC_KEY="${SSH_PUBLIC_KEY:-}"
SWAP_SIZE="${SWAP_SIZE:-2G}"
REBOOT_TIME="${REBOOT_TIME:-04:30}"
APP_DIR="/opt/capiturtle"

export DEBIAN_FRONTEND=noninteractive

log() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33mWARN: %s\033[0m\n' "$*" >&2; }
die() {
  printf '\033[1;31mERROR: %s\033[0m\n' "$*" >&2
  exit 1
}
trap 'die "line ${LINENO}: command failed: ${BASH_COMMAND}"' ERR

# --- Preflight ---------------------------------------------------------------

[[ ${EUID} -eq 0 ]] || die "run this script with sudo"

# shellcheck source=/dev/null
. /etc/os-release
[[ ${ID} == "ubuntu" ]] || die "Ubuntu Server is required (found: ${ID})"
CODENAME="${UBUNTU_CODENAME:-${VERSION_CODENAME}}"

ADMIN_USER="${SUDO_USER:-}"
if [[ -z ${SSH_PUBLIC_KEY} && -n ${ADMIN_USER} && ${ADMIN_USER} != "root" ]]; then
  admin_keys="$(getent passwd "${ADMIN_USER}" | cut -d: -f6)/.ssh/authorized_keys"
  if [[ -s ${admin_keys} ]]; then SSH_PUBLIC_KEY="$(cat "${admin_keys}")"; fi
fi
[[ -n ${SSH_PUBLIC_KEY} ]] ||
  die "no SSH public key: run ssh-copy-id first, or set SSH_PUBLIC_KEY (see infra/README.md)"

# Refuse anything that is not a valid public key, to avoid a lockout.
keys_file="$(mktemp)"
trap 'rm -f "${keys_file}"' EXIT
grep -Ev '^[[:space:]]*(#|$)' <<<"${SSH_PUBLIC_KEY}" >"${keys_file}" || true
[[ -s ${keys_file} ]] || die "SSH_PUBLIC_KEY is empty"
ssh-keygen -l -f "${keys_file}" >/dev/null 2>&1 || die "SSH_PUBLIC_KEY is not a valid public key"

log "Ubuntu ${VERSION_ID} (${CODENAME}), deploy user: ${DEPLOY_USER}"

# --- Base packages -----------------------------------------------------------

log "Installing base packages"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq --no-install-recommends \
  ca-certificates curl gnupg openssh-server \
  ufw fail2ban python3-systemd \
  unattended-upgrades apt-listchanges \
  qemu-guest-agent
systemctl enable --now qemu-guest-agent >/dev/null 2>&1 ||
  warn "qemu-guest-agent not started: enable the QEMU Guest Agent option in Proxmox"

# --- Swap ----------------------------------------------------------------------

if [[ -z "$(swapon --show --noheadings)" ]]; then
  log "Creating a ${SWAP_SIZE} swap file"
  [[ -f /swapfile ]] || fallocate -l "${SWAP_SIZE}" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
else
  log "Swap already active, skipping"
fi

# --- Deploy user ---------------------------------------------------------------

log "Configuring user ${DEPLOY_USER}"
if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "${DEPLOY_USER}"
fi
passwd --lock "${DEPLOY_USER}" >/dev/null # no password at all: SSH key only

deploy_home="$(getent passwd "${DEPLOY_USER}" | cut -d: -f6)"
install -d -m 700 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${deploy_home}/.ssh"
authorized_keys="${deploy_home}/.ssh/authorized_keys"
touch "${authorized_keys}"
while IFS= read -r key; do
  grep -qxF "${key}" "${authorized_keys}" || echo "${key}" >>"${authorized_keys}"
done <"${keys_file}"
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${authorized_keys}"
chmod 600 "${authorized_keys}"

install -d -m 750 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${APP_DIR}"

# --- SSH hardening ---------------------------------------------------------------

log "Hardening SSH (key only, no root login)"
# sshd keeps the first value it reads: 00- wins over 50-cloud-init.conf.
cat >/etc/ssh/sshd_config.d/00-capiturtle.conf <<'EOF'
# Managed by infra/scripts/provision.sh (CapiTurtle). Do not edit by hand.
PermitRootLogin no
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
AuthenticationMethods publickey
PermitEmptyPasswords no
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
EOF
chmod 644 /etc/ssh/sshd_config.d/00-capiturtle.conf
install -d -m 755 /run/sshd
sshd -t || die "invalid sshd configuration, SSH was not reloaded"
[[ "$(sshd -T | awk '$1 == "passwordauthentication" { print $2 }')" == "no" ]] ||
  die "password authentication is still enabled: check /etc/ssh/sshd_config.d/"
systemctl try-reload-or-restart ssh

if [[ -n ${ADMIN_USER} && ${ADMIN_USER} != "root" && ${ADMIN_USER} != "${DEPLOY_USER}" ]]; then
  admin_home="$(getent passwd "${ADMIN_USER}" | cut -d: -f6)"
  [[ -s "${admin_home}/.ssh/authorized_keys" ]] ||
    warn "${ADMIN_USER} has no SSH key: it can now only log in from the Proxmox console"
fi

# --- Firewall ------------------------------------------------------------------

log "Configuring UFW (22, 80, 443 only)"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow 22/tcp comment 'SSH' >/dev/null
ufw allow 80/tcp comment 'HTTP (Caddy)' >/dev/null
ufw allow 443/tcp comment 'HTTPS (Caddy)' >/dev/null
ufw allow 443/udp comment 'HTTP/3 (Caddy)' >/dev/null
ufw --force enable >/dev/null

# --- fail2ban --------------------------------------------------------------------

log "Configuring fail2ban (sshd jail)"
cat >/etc/fail2ban/jail.d/capiturtle.local <<'EOF'
# Managed by infra/scripts/provision.sh (CapiTurtle). Do not edit by hand.
[DEFAULT]
backend = systemd
banaction = ufw
bantime = 1h
findtime = 10m
maxretry = 5

[sshd]
enabled = true
EOF
systemctl enable fail2ban >/dev/null 2>&1
systemctl restart fail2ban

# --- Unattended upgrades -----------------------------------------------------------

log "Configuring unattended-upgrades (security updates, reboot at ${REBOOT_TIME})"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
cat >/etc/apt/apt.conf.d/52capiturtle-unattended-upgrades <<EOF
// Managed by infra/scripts/provision.sh (CapiTurtle). Do not edit by hand.
Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "${REBOOT_TIME}";
EOF
systemctl enable --now unattended-upgrades >/dev/null 2>&1

# --- Docker Engine and Compose plugin -------------------------------------------------

log "Installing Docker Engine and the Compose plugin"
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do
  if dpkg -s "${pkg}" >/dev/null 2>&1; then apt-get remove -yq "${pkg}"; fi
done

install -d -m 755 /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
curl -fsSI "https://download.docker.com/linux/ubuntu/dists/${CODENAME}/Release" >/dev/null ||
  die "the Docker repository does not support Ubuntu ${CODENAME} yet"
cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

apt-get update -q
apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Rotate container logs, otherwise they grow until the disk is full.
cat >/etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
systemctl enable docker containerd >/dev/null 2>&1
systemctl restart docker

# Membership of the docker group is equivalent to root: deploy gets no sudo.
usermod -aG docker "${DEPLOY_USER}"

# --- Summary -------------------------------------------------------------------------

log "Done"
docker --version
docker compose version
ufw status verbose | sed -n '1,20p'
sleep 2
fail2ban-client status sshd || warn "fail2ban is not answering yet: check with sudo fail2ban-client status sshd"
cat <<EOF

Next steps:
  1. Keep this session open and, from your computer, test:  ssh ${DEPLOY_USER}@<vm-ip>
  2. Then check that a password login is refused (see infra/README.md).
EOF
