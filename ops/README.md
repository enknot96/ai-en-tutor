# ops: VPS 構築と運用の手順

さくらの VPS（大阪・2GB・Ubuntu 26.04 LTS）に、`git push`（または手動実行）で自動デプロイされる状態を作る手順です。
2026-11-29 に、実際に構築した内容を反映しました。**コマンドは、サーバーで実行する前に、読んで確認してください。**「要確認」は、実行前に公式で確かめる項目です。

## 構成

```
iPhone / PC ──HTTPS──> Nginx(80/443) ──> Next.js standalone (127.0.0.1:3000, systemd)
                                          └─ GPT-Live：接続の申込書（SDP）だけ自分のサーバーを経由し、
                                             音声はブラウザと OpenAI が直接やりとりする想定（未確認）
GitHub Actions: build ─> rsync ─> /opt/ai-english-coach/releases/<sha> ─> current(symlink) ─> restart ─> health check
```

- 最初のデプロイでは **Postgres を入れない**（保存機能は、まだない）。
- Next.js は **ビルド済み**（`.next/standalone`、約 43MB）を送る。VPS で `pnpm install` や `pnpm build` はしない。
- Apache は入れない（このアプリでは、役割がない）。

## 置き換える値

| 記号 | 意味 |
| --- | --- |
| `<VPS_IP>` | VPS の IPv4 アドレス |
| `coach.example.com` | 使うサブドメイン（`ops/nginx/ai-english-coach.conf` の `server_name`） |
| `admin` | 管理用ユーザー（sudo 可。自分の鍵でログイン） |
| `deploy` | CI 専用ユーザー（`systemctl restart` だけ sudo 可） |
| `coach` | アプリを動かすユーザー（ログイン不可） |

## さくらの VPS で分かっていること

- 大阪の Linux 通常容量プランは、新規申し込みが止まっていた時期があった。2G プランは、大容量ストレージのオプションと一緒に申し込めた（初回のみ手数料）。申し込む前に、コントロールパネルで、今の状況を確認する。
- お試し期間中は、**OP25B（25 番ポートの送信を遮断）と、帯域の制限**がある。
- 26.04 のイメージ：初期ユーザーは `ubuntu`。**swap なし、snapd なし**。タイムゾーンは JST。`unattended-upgrades` は有効。
- `sudo` は **sudo-rs**。パスワードを聞く表示が `[sudo: authenticate] Password:`。`visudo -c` は使えた。
- OpenSSH のログは、`sshd-session` というプロセス名で出る。fail2ban の初期設定は、それでも、失敗を数えられた。
- さくらの**パケットフィルターは、IPv6 には効かない**。IPv6 を守るのは、`ufw` だけ。
- `.dev` ドメインは **HSTS preload**。証明書を入れる前は、ブラウザーで `http://` を開けない（`curl` なら確認できる）。
- iPhone のテザリング（携帯回線）からは、NAT64 経由（`64:ff9b::...`）で届く。

## 順序

### 1. 初期設定（I-1）
1. コントロールパネルで SSH 公開鍵を登録して契約する。**お試し期間の終了日を、`docs/ops-notes.md` に控える**。
2. 初回ログイン後、管理ユーザーを作る。

```bash
sudo adduser admin
sudo usermod -aG sudo admin
sudo install -d -m 700 -o admin -g admin /home/admin/.ssh
sudo install -m 600 -o admin -g admin ~/.ssh/authorized_keys /home/admin/.ssh/authorized_keys   # 公開鍵を引き継ぐ
```

3. **別のターミナルで** `ssh admin@<VPS_IP>` が通ることを確認してから、root とパスワードのログインを止める（締め出し防止のため、元のセッションは開いたままにする）。

```bash
sudo tee /etc/ssh/sshd_config.d/10-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
sudo sshd -t && sudo systemctl reload ssh
```

- ファイル名は **`10-` で始める**。sshd は、**最初に読んだ値を使う**。`99-` だと、先に読まれる別のファイル（例：`50-cloud-init.conf`）の設定に、負ける。
- 確認：`sudo sshd -T | grep -E 'permitrootlogin|passwordauthentication|kbdinteractiveauthentication'`

4. 更新と自動再起動。

```bash
sudo apt update && sudo apt upgrade -y
timedatectl                                  # 26.04 のさくらのイメージは、最初から JST
systemctl status unattended-upgrades         # 最初から有効
```

カーネル更新のあと、3:00 に自動で再起動する設定（`/etc/apt/apt.conf.d/99auto-reboot`）。24 時間稼働でも、カーネルの修正を放置しないため。ログイン中でも再起動するので、注意する。

```bash
sudo tee /etc/apt/apt.conf.d/99auto-reboot <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-WithUsers "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:00";
EOF
```

（要確認：設定項目は、`unattended-upgrades` の公式の設定名。実際の VPS のファイルと、照合する。）

完了条件：鍵だけで SSH でき、パスワードでは入れない。

### 2. ファイアウォールと swap（I-2）
**`ufw` を有効にする前に、必ず 22 番を許可する。**

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo apt install -y fail2ban
```

```bash
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf
sudo sysctl --system
free -m && df -h
```

- コントロールパネルの**パケットフィルター**にも、SSH（TCP 22）と Web（TCP 80、443）だけを許可する設定を入れる。IPv6 には効かないので、`ufw` と、両方で守る。
- `free -m` の結果を、`docs/ops-notes.md` に記録する。

### 3. Node.js、ユーザー、ディレクトリ、systemd（I-4）
Node は **CI と同じメジャー（26）**にそろえる。Node 26 は、2026-10-28 から Active LTS（サポートは 2029-04-30 まで）。

```bash
curl -fsSL https://deb.nodesource.com/setup_26.x -o nodesource_setup.sh
less nodesource_setup.sh        # 中身を読んでから実行する（要確認：NodeSource の公式手順）
sudo bash nodesource_setup.sh
sudo apt install -y nodejs
node --version
```

```bash
sudo useradd --create-home --shell /bin/bash deploy
sudo useradd --system --no-create-home --shell /usr/sbin/nologin coach
sudo install -d -o deploy -g deploy /opt/ai-english-coach /opt/ai-english-coach/releases
```

- `useradd` は、パスワードを設定しないので、`deploy` は、パスワードでは、ログインできない（鍵だけ）。
- `deploy` の鍵の登録は、「7. 自動デプロイ」で行う。

環境変数のファイル（値は自分で入れる。**Git に入れない**）。

```bash
sudo install -m 640 -o root -g coach /dev/null /etc/ai-english-coach.env
sudoedit /etc/ai-english-coach.env      # 項目は ops/ai-english-coach.env.example を見る
```

必要な項目（名前だけ）：`OPENAI_API_KEY`、`ELEVENLABS_API_KEY`、`GUARDIAN_API_KEY`、`DATABASE_URL`、`BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`。古いパスワードログインの `APP_PASSWORD` と `AUTH_SECRET` は、Google ログインが動いたあとに、不要になる（コードを消すときに、一緒に外す）。`ELEVENLABS_VOICE_ID` は、声を固定したいときだけ。

systemd のユニット。

```bash
sudo cp ops/systemd/ai-english-coach.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable ai-english-coach   # 起動は、最初のデプロイの後
```

`deploy` が、再起動だけ、パスワードなしでできるようにする。**一時ファイルに書いて、検査してから、置く**（文法を間違えると、sudo が使えなくなるため）。

```bash
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart ai-english-coach' > /tmp/ai-english-coach.sudoers
sudo visudo -cf /tmp/ai-english-coach.sudoers
sudo install -m 440 -o root -g root /tmp/ai-english-coach.sudoers /etc/sudoers.d/ai-english-coach
rm /tmp/ai-english-coach.sudoers
```

この 1 行の文字列は、`.github/workflows/deploy.yml` の `sudo systemctl restart ai-english-coach` と、一致している必要がある。**変えると、CI がパスワードを求められて止まる。**

### 4. Nginx（I-3）
```bash
sudo apt install -y nginx
sudo cp ops/nginx/proxy-common.conf /etc/nginx/snippets/proxy-common.conf
sudo cp ops/nginx/ai-english-coach.conf /etc/nginx/sites-available/ai-english-coach
sudoedit /etc/nginx/sites-available/ai-english-coach     # server_name を自分のサブドメインにする
sudo ln -s /etc/nginx/sites-available/ai-english-coach /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Nginx のバージョンが、画面や応答に出ないようにする。26.04 の初期値は `server_tokens build;` で、certbot が足す 80 番のブロックから、バージョンが漏れる。

```bash
sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.orig
sudo sed -i 's/server_tokens build;/server_tokens off;/' /etc/nginx/nginx.conf
sudo nginx -t && sudo systemctl reload nginx
```

- リポジトリの `ai-english-coach.conf` は、**certbot を実行する前の形**。certbot が、サーバー上のファイルに、443 の設定と、80 → 443 の転送を追加するので、サーバー上のファイルは、リポジトリと、異なる。
- レート制限（1 分に 6 回、IP ごと）は、`/api/live/session`、`/api/lessons/prepare` の 2 つが、**同じ枠を共有**する。1 回のレッスンで、2 回使う想定。
- `/api/lessons/prepare` が 60 秒を超える場合は、`proxy_read_timeout` を延ばす（Nginx の既定は 60 秒。所要時間は、未計測）。

### 5. ドメインと HTTPS（I-6）
1. DNS で、サブドメインの **A レコード**を `<VPS_IP>` に向ける（TTL は短め。Cloudflare の場合は、**DNS only**）。反映に時間がかかるので、**早めに設定する**。
2. Certbot は、**apt** で入れる。26.04 のさくらのイメージには、snapd がなく、snap を足すと、常駐の仕組みが増える。apt なら、`unattended-upgrades` で更新される。

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx
sudo certbot renew --dry-run
systemctl list-timers | grep certbot      # 自動更新のタイマー
```

**注意**：本番（`NODE_ENV=production`）では、ログインの Cookie が `Secure` になる。**HTTPS が使えるまで、ログインは成功しない**。HTTP の IP アドレスでは、`/api/health` の確認までにする。

### 6. 外からの安全確認（I-7）
別のネットワーク（スマホの回線など）から、開いているポートが 22、80、443 だけであることを確認する。`:3000` に、外から繋がらないことも確認する。サーバー上では、`sudo ss -tlnp` で、Node が `127.0.0.1:3000`（`0.0.0.0:3000` ではない）で待っていることを確認する。

### 7. 自動デプロイ（I-8）
1. **デプロイ専用の鍵**を、自分の PC で作る（パスフレーズなし。CI 用）。

```bash
ssh-keygen -t ed25519 -f ~/.ssh/ai-coach-deploy -C github-actions-deploy -N ""
```

2. 公開鍵を、VPS の `deploy` ユーザーの `authorized_keys` に登録する。**先頭に `restrict` を付ける**（端末、ポート転送、エージェント転送などを禁止する。コマンドの実行は、できる）。

```bash
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
echo 'restrict <公開鍵の中身（ssh-ed25519 AAAA... github-actions-deploy）>' | sudo tee /home/deploy/.ssh/authorized_keys
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

3. GitHub の Secrets に、3 つを登録する（秘密鍵は、**このリポジトリに置かない**）。

| Secret | 中身 |
| --- | --- |
| `SSH_PRIVATE_KEY` | `~/.ssh/ai-coach-deploy`（秘密鍵）の中身 |
| `SSH_KNOWN_HOSTS` | `ssh-keyscan -t ed25519 <VPS_IP>` の出力（**フィンガープリントを、初回の SSH 接続時の値、または、コントロールパネルのものと照合**する） |
| `SSH_HOST` | `<VPS_IP>` |

`SSH_KNOWN_HOSTS` は **IP で登録**する。`deploy.yml` も、IP（`SSH_HOST`）で接続する。

4. `.github/workflows/deploy.yml` は、`main` への push と、手動実行（Actions 画面の「Run workflow」）で動く。**最初は、手動実行で試す。** ファイルが `main` にないと、手動実行のボタンが出ない（要確認）。手動実行のとき、「Use workflow from」で、ほかのブランチを選べるかは、未確認。
5. 失敗したときは、ワークフローが、自動で前のリリースに戻す（初回は、戻る先がない）。
6. CI の Node は **26**。Node 25 以降は Corepack が同梱されないので、`npm install -g corepack` を先に実行している。Next.js 16.4.6 と Node 26 の組み合わせは、CI のビルドで確かめる（未確認）。

### 8. PostgreSQL 18（P0）
Ubuntu 26.04 の `postgresql` パッケージは、**PostgreSQL 18**（packages.ubuntu.com で確認済み）。外には開けない（`localhost` だけ）。

1. **入れる前に**、`free -m` を記録する（`docs/ops-notes.md`）。
2. 導入と確認。

```bash
sudo apt install -y postgresql
psql --version                      # 18.x
sudo ss -tlnp | grep 5432           # 127.0.0.1 だけで待っていること
```

3. 小さい設定を入れる（値は、メモリを見ながら調整する）。パスは Debian 系の標準の場所（要確認：`ls /etc/postgresql/18/main/conf.d`）。

```bash
sudo cp ops/postgres/tuning.conf /etc/postgresql/18/main/conf.d/tuning.conf
sudo systemctl restart postgresql
```

4. アプリ用のロールと DB を作り、接続 URL を環境変数のファイルに足す。**パスワードは、画面にも履歴にも出ない。実行は 1 回だけ**（2 回やると `DATABASE_URL` が重複する）。

```bash
PW=$(openssl rand -hex 24)
sudo -u postgres psql -c "CREATE ROLE piyo_app LOGIN PASSWORD '$PW';"
sudo -u postgres createdb -O piyo_app piyo
printf 'DATABASE_URL=postgres://piyo_app:%s@127.0.0.1:5432/piyo\n' "$PW" | sudo tee -a /etc/ai-english-coach.env >/dev/null
unset PW
sudo grep -c '^DATABASE_URL=' /etc/ai-english-coach.env      # 1 と出れば成功
```

5. アプリの起動順を、Postgres のあとにする（`After=postgresql.service`）。

```bash
sudo cp ops/systemd/ai-english-coach.service /etc/systemd/system/
sudo systemctl daemon-reload
```

6. **テーブルを作る（移行）。** VPS では、`drizzle-kit` を動かさない。**自分の Mac から、SSH トンネルで、VPS の Postgres に繋いで実行する。**

```zsh
# ターミナル A：トンネルを開く（開いたままにする）。繋がらないときは、ホスト名を指定する： -o HostName=<ドメイン>
ssh -N -L 55432:127.0.0.1:5432 piyo
```

```zsh
# ターミナル B：DATABASE_URL は、VPS で `sudo grep '^DATABASE_URL=' /etc/ai-english-coach.env` を実行して、
# 値の「127.0.0.1:5432」を「127.0.0.1:55432」に替えたものを、貼る（入力は見えない）
cd ~/projects/ai-en-tutor && read -s "U?DATABASE_URL: " && DATABASE_URL="$U" pnpm exec drizzle-kit migrate; unset U
```

7. **毎日のバックアップ**（7 日分を残す）を入れる。

```bash
sudo install -m 755 ops/backup/pg-backup.sh /usr/local/bin/pg-backup.sh
sudo install -d -o postgres -g postgres -m 700 /var/backups/pg
sudo cp ops/systemd/pg-backup.service ops/systemd/pg-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pg-backup.timer
sudo systemctl start pg-backup.service && sudo ls -l /var/backups/pg      # フォルダーは postgres だけが読める（700）ので sudo が要る
systemctl list-timers | grep pg-backup
```

8. **リストアを、1 回、実際に試す**（試していないバックアップは、無いのと同じ）。

```bash
sudo -u postgres createdb piyo_restore_test
sudo gunzip -c /var/backups/pg/piyo-<日時>.sql.gz | sudo -u postgres psql -d piyo_restore_test -q
sudo -u postgres psql -d piyo_restore_test -c '\dt'
sudo -u postgres dropdb piyo_restore_test
```

- バックアップは、VPS の中にしかない。**VPS の外へのコピーは、まだ決めていない**（VPS が壊れると、一緒に失う）。ログインしたユーザーの情報が入るので、外に出すときは、暗号化を検討する。
- Google のログインには、`BETTER_AUTH_URL=https://<ドメイン>` が要る。Google Cloud の「リダイレクト URI」に、`https://<ドメイン>/api/auth/callback/google` を登録済みであること。

## 記録（Git に入れない）

実際の IP アドレス、ドメイン、メモリの実測値、お試し期間の終了日は、**このファイルに書かない**。公開リポジトリに出さないため、`docs/ops-notes.md`（`.gitignore` 済み）に書く。

構築直後に記録する項目：`free -m`（アイドル時と会話中）、`df -h`、お試し期間の終了日、IP とドメイン、ポートの確認結果。

## 初回デプロイのあとに確認すること

1. Actions が成功し、`curl -fsS https://coach.example.com/api/health` が `{"ok":true}` を返す。
2. `sudo ss -tlnp` に `127.0.0.1:3000`（node）が出る。
3. 外のネットワークから、3000 番が繋がらない（timed out）。
4. `journalctl -u ai-english-coach -n 100` に、`EACCES` などのエラーがない（実行中に `.next/cache` へ書き込む場合、`coach` は、リリースのフォルダーに書き込めない）。
5. iPhone（Safari と Chrome）で、ログイン → 記事を選ぶ → 会話できる。
6. `free -m` を、アイドル時と会話中に記録する。

## 日常の確認

```bash
free -m
df -h
systemctl status ai-english-coach nginx
journalctl -u ai-english-coach -n 100
curl -fsS https://coach.example.com/api/health
```

## 手動での切り戻し

```bash
cd /opt/ai-english-coach
ls -1dt releases/*                              # 古いリリースを確認
ln -sfn releases/<前のsha> current
sudo systemctl restart ai-english-coach
```
