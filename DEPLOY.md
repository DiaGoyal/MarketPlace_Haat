# Deploying Haat

Haat runs as eight containers, so it needs a small server (a VPS) rather than a static host.
Any Linux box with 2 GB of RAM works: DigitalOcean, AWS Lightsail or EC2, Hetzner, or Oracle Cloud's free tier.

## 1. Server
1. Create an Ubuntu 22.04 or 24.04 server and open ports **80** and **443** in its firewall. Leave everything else closed.
2. Install Docker: `curl -fsSL https://get.docker.com | sh`

## 2. Domain
Point an A record for your domain (for example `shop.yourname.com`) at the server's IP.
No domain yet? Use `<server-ip>.sslip.io`, for example `203.0.113.7.sslip.io`. It resolves to your IP and Caddy can still get a real HTTPS certificate for it.

## 3. Configure and start
```bash
git clone <your-repo-url> haat && cd haat
cp .env.prod.example .env.prod
nano .env.prod          # set DOMAIN and every password; JWT_SECRET: openssl rand -hex 32
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml ps      # everything should say running / healthy
```
Open `https://<your domain>`, log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, go to **Admin** and press **Load demo data** to fill the shop with sample stores.

## 4. Day-to-day
- Logs: `docker compose -f docker-compose.prod.yml logs -f gateway orders payments`
- Update: `git pull && docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`
- Back up the database: `docker compose -f docker-compose.prod.yml exec mongo mongodump -u $MONGO_USER -p $MONGO_PASS --authenticationDatabase admin --archive > backup.archive`

## Notes
- Only Caddy is exposed. MongoDB, RabbitMQ and the services live on a private Docker network.
- Payments are simulated. Do not collect real card details.
- Resume line: "Deployed on a VPS with Docker Compose, Caddy reverse proxy and automatic HTTPS."
