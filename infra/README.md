# Infrastructure

L'application de production tourne sur une **VM Ubuntu Server LTS** hébergée sur **Proxmox**, avec Docker Compose. Ce document décrit comment préparer cette VM, de la création dans Proxmox jusqu'à l'installation de Docker.

| Fichier                                            | Rôle                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| [`scripts/provision.sh`](scripts/provision.sh)     | Durcit la VM et installe Docker. Idempotent : on peut le relancer. |
| `docker-compose.yml`, `Caddyfile` (CAP-20)         | Stack de production : Caddy, API, worker, web, PostgreSQL, Valkey… |
| [`docker-compose.dev.yml`](docker-compose.dev.yml) | Développement local : PostgreSQL et Valkey seulement.              |
| `scripts/` : sauvegarde et déploiement (CAP-22/23) | Scripts d'exploitation, ajoutés avec leurs tickets.                |

## Ce que fait le script de provisionnement

| Étape                | Résultat                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Paquets de base      | Système à jour, `qemu-guest-agent`, `curl`, `ca-certificates`.                                                                                  |
| Swap                 | Crée un fichier d'échange de 2 Go (`SWAP_SIZE`) **seulement si** la VM n'en a aucun.                                                            |
| Utilisateur `deploy` | Compte non root, **sans mot de passe** (verrouillé), connexion par clé SSH uniquement, membre du groupe `docker`, **sans `sudo`**.              |
| Dossier de l'app     | `/opt/capiturtle`, appartenant à `deploy` : il accueillera le `docker-compose.yml` et le fichier `.env`.                                        |
| SSH                  | `/etc/ssh/sshd_config.d/00-capiturtle.conf` : clé uniquement, mot de passe désactivé, `root` interdit. Configuration testée avant rechargement. |
| Pare-feu UFW         | Tout est refusé en entrée sauf **22** (SSH), **80** et **443** (Caddy, dont 443/udp pour HTTP/3).                                               |
| fail2ban             | Prison `sshd` : 5 échecs en 10 minutes, bannissement d'une heure, appliqué par UFW.                                                             |
| unattended-upgrades  | Mises à jour de sécurité automatiques, redémarrage automatique à 04:30 si nécessaire (`REBOOT_TIME`).                                           |
| Docker               | Docker Engine, `docker compose` et `buildx` depuis le dépôt officiel `download.docker.com`, rotation des logs (3 × 10 Mo par conteneur).        |

## 1. Créer la VM dans Proxmox

### Réglages recommandés

| Paramètre                  | Valeur                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| Système                    | Ubuntu Server LTS (26.04 au moment de l'écriture), ISO `live-server`                             |
| Processeur                 | 2 cœurs, type `x86-64-v2-AES` ou `host`                                                          |
| Mémoire                    | **4 Go** recommandés. 2 Go suffisent pour démarrer, avec le fichier d'échange (voir ci-dessous). |
| Disque                     | 40 Go, contrôleur VirtIO SCSI single, cache par défaut, option _Discard_ cochée                  |
| Réseau                     | VirtIO, pont `vmbr0`                                                                             |
| Options → Start at boot    | **Oui** : la VM redémarre avec l'hôte Proxmox.                                                   |
| Options → QEMU Guest Agent | **Activé** : Proxmox peut alors arrêter proprement la VM et afficher son adresse IP.             |

**Mémoire.** La stack complète (PostgreSQL, Valkey, API, worker, web, Caddy, Gotenberg) tient en environ 1,5 Go au repos, mais Gotenberg lance un Chromium à chaque PDF. Avec 2 Go, le swap évite que le noyau tue un conteneur ; passer à 4 Go dès que possible (_Hardware → Memory_, puis arrêt et démarrage complets de la VM).

### Installation d'Ubuntu

1. Choisir **Ubuntu Server (minimized)** : moins de paquets, donc moins de surface d'attaque et de mises à jour.
2. Créer le compte d'administration demandé par l'installeur (ex. `admin`). Il garde `sudo` ; c'est lui qui lance le script.
3. Cocher **Install OpenSSH server**. Ne pas importer de clé depuis GitHub ici : on l'ajoute à l'étape 2.
4. Ne cocher **aucun** _snap_ proposé, et surtout pas Docker : le snap Docker est remplacé par les paquets officiels.

**Vérifier qu'une VM existante est en version minimisée :** le fichier `/etc/dpkg/dpkg.cfg.d/excludes` n'existe que sur une installation minimisée.

```bash
test -f /etc/dpkg/dpkg.cfg.d/excludes && echo "minimized" || echo "standard"
```

Une installation standard fonctionne aussi avec le script ; il n'est pas nécessaire de réinstaller.

### Après l'installation

- **Retirer l'ISO** : _Hardware → CD/DVD Drive → Edit → Do not use any media_. Sinon la VM peut redémarrer sur l'installeur.
- **Adresse IP fixe** : réserver l'adresse de la VM dans le serveur DHCP de la box ou du routeur (le plus simple), ou la fixer dans `/etc/netplan/`. Le DNS et la redirection des ports 80 et 443 de la box pointeront vers cette adresse.
- **Fuseau horaire** : on garde **UTC** sur la VM (logs comparables, pas de changement d'heure). Les horaires métier, comme la clôture d'Euronext à 17h30 heure de Paris, sont gérés par l'application.

## 2. Autoriser votre clé SSH

À faire **depuis votre ordinateur**. Utiliser une clé dédiée au serveur plutôt que celle de GitHub :

```bash
ssh-keygen -t ed25519 -C "capiturtle-vm" -f ~/.ssh/capiturtle_vm
ssh-copy-id -i ~/.ssh/capiturtle_vm.pub admin@<ip-de-la-vm>   # demande encore le mot de passe
ssh -i ~/.ssh/capiturtle_vm admin@<ip-de-la-vm>               # doit entrer SANS mot de passe
```

Puis, pour ne plus taper les options, dans `~/.ssh/config` :

```
Host capiturtle
  HostName <ip-de-la-vm>
  User deploy
  IdentityFile ~/.ssh/capiturtle_vm
  IdentitiesOnly yes

Host capiturtle-admin
  HostName <ip-de-la-vm>
  User admin
  IdentityFile ~/.ssh/capiturtle_vm
  IdentitiesOnly yes
```

## 3. Lancer le script

Connecté en `admin` sur la VM (`ssh capiturtle-admin`) :

```bash
curl -fsSLO https://raw.githubusercontent.com/axelberret-git/capiturtle/main/infra/scripts/provision.sh
less provision.sh            # relire ce qu'on exécute en root
sudo bash provision.sh
```

Sans `SSH_PUBLIC_KEY`, le script reprend les clés de `~admin/.ssh/authorized_keys` pour le compte `deploy`. Il refuse de continuer s'il n'en trouve aucune ou si une clé est invalide : impossible de se retrouver enfermé dehors.

Variables disponibles :

```bash
sudo DEPLOY_USER=deploy \
     SSH_PUBLIC_KEY="ssh-ed25519 AAAA... capiturtle-vm" \
     SWAP_SIZE=2G \
     REBOOT_TIME=04:30 \
     bash provision.sh
```

## 4. Vérifier

**Garder la session en cours ouverte** et tester depuis un **nouveau** terminal :

```bash
ssh capiturtle 'id && docker compose version'        # deploy, groupe docker, Compose installé
ssh -o PubkeyAuthentication=no admin@<ip-de-la-vm>    # doit répondre « Permission denied (publickey) »
ssh root@<ip-de-la-vm>                                # doit être refusé
```

Sur la VM :

```bash
sudo ufw status verbose               # deny (incoming), 22, 80, 443 seulement
sudo fail2ban-client status sshd      # prison active
sudo sshd -T | grep -E 'passwordauthentication|permitrootlogin'   # no / no
systemctl status unattended-upgrades docker --no-pager
docker run --rm hello-world           # en tant que deploy
```

En cas de problème d'accès SSH, la **console Proxmox** permet toujours de se connecter localement avec le mot de passe du compte `admin` : seule la connexion SSH par mot de passe est désactivée.

## Points de vigilance

- **Docker contourne UFW.** Un port publié par un conteneur (`ports: "5432:5432"`) est ouvert sur Internet, même si UFW ne l'autorise pas, car Docker écrit ses propres règles iptables. Dans `docker-compose.yml`, **seul Caddy publie des ports** (80 et 443). PostgreSQL, Valkey et Gotenberg restent sur le réseau interne de Compose, sans `ports:`. Pour un accès ponctuel, publier sur `127.0.0.1` uniquement (`"127.0.0.1:5432:5432"`) et passer par un tunnel SSH.
- **Groupe `docker` = root.** Un membre du groupe `docker` peut monter `/` dans un conteneur. Le compte `deploy` n'a pas `sudo`, mais sa clé SSH doit être protégée comme une clé root. La clé de déploiement de la CI (CAP-22) sera une clé distincte, ajoutée à `~deploy/.ssh/authorized_keys`.
- **Mises à jour de Docker.** unattended-upgrades n'applique que les mises à jour de sécurité d'Ubuntu. Docker se met à jour manuellement : `sudo apt update && sudo apt upgrade`, puis vérifier que la stack redémarre.
- **Redémarrage automatique.** À 04:30 (UTC), uniquement si une mise à jour l'exige. Les conteneurs avec `restart: unless-stopped` repartent seuls.
- **Fichiers gérés par le script.** Les fichiers marqués `Managed by infra/scripts/provision.sh` sont réécrits à chaque exécution : modifier le script, pas le fichier sur la VM.

## Modifier le script

Après une modification, vérifier la syntaxe avec ShellCheck :

```bash
docker run --rm -v "$PWD/infra/scripts:/mnt:ro" koalaman/shellcheck:v0.10.0 provision.sh
```

Pour un test plus complet sans VM, on peut l'exécuter dans un conteneur `ubuntu:26.04`, en simulant `systemctl` et `ufw`, qui demandent systemd et iptables. La version actuelle a été validée ainsi :

- les paquets s'installent ;
- le compte `deploy` est créé avec sa clé ;
- la configuration `sshd` effective est bonne ;
- une deuxième exécution ne change rien ;
- une clé invalide est refusée.
