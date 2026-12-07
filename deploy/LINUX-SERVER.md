# Run the MyDNAPedia LIMS nonstop on a Linux server

This is for the IT team. It takes about 10 minutes and one command.
After it, the LIMS:

- starts by itself whenever the server boots,
- restarts by itself within seconds if it ever stops,
- keeps running when nobody is logged in to the server,
- keeps a backup of all data every night at 01:30.

Works on Ubuntu 22.04 / 24.04, Debian 12, and RHEL / Rocky / AlmaLinux 9.

## What the server needs

- Internet access during setup (it downloads Node.js 22 and Caddy).
- A user that can run `sudo`.
- The port people will use open in the firewall / cloud security group
  (for `admin.mydnapedia.org:8080` that is TCP 8080).
- The DNS name `admin.mydnapedia.org` pointing to this server's public IP.

## Steps

1. Copy the LIMS zip (for example `MyDNAPedia-LIMS-v1.44.zip`) onto the server,
   for example with WinSCP, or `scp MyDNAPedia-LIMS-v1.44.zip user@server:~`.
2. Stop any copy of the LIMS that was started by hand (for example a test copy
   on port 8080), so the port is free.
3. Run:

   ```bash
   sudo apt-get install -y unzip      # on RHEL/Rocky: sudo dnf install -y unzip
   unzip MyDNAPedia-LIMS-v1.44.zip
   cd MyDNAPedia-LIMS-v1.44
   sudo bash deploy/setup-server.sh admin.mydnapedia.org:8080
   ```

4. At the end it prints the address and a **one-time admin password**
   (also saved in `/var/lib/mydnapedia-lims/FIRST-SIGN-IN.txt`).
   Open `http://admin.mydnapedia.org:8080/login`, sign in as
   `admin@mydnapedia.org` with that password, and set a new one.
5. Under **Admin → Report Centre**, upload the Report Studio file from the
   zip's `studio/` folder once.

The live copy starts empty (no dummy data) and does not show "Test version".

## Choosing the address

| You type | People open | Notes |
|---|---|---|
| `admin.mydnapedia.org:8080` | http://admin.mydnapedia.org:8080 | Plain http on 8080 |
| `10.20.30.2` | http://10.20.30.2 | Plain http on 80, office/VPN |
| `admin.mydnapedia.org` | https://admin.mydnapedia.org | https with a free certificate that renews itself; needs ports 80 and 443 open |

Plain http is not encrypted. It is fine inside the office or a VPN. If
partners use it over the open internet, switch to https by running the
setup again with just the name: `sudo bash deploy/setup-server.sh admin.mydnapedia.org`.
Running the setup again never touches the data.

## Where things are

| What | Where |
|---|---|
| Program | `/opt/mydnapedia-lims` |
| Data (database, reports, uploads) | `/var/lib/mydnapedia-lims` |
| Nightly backups | `/var/lib/mydnapedia-lims/backups` |
| Settings | `/etc/mydnapedia-lims.env` |
| Web front door (Caddy) | `/etc/caddy/Caddyfile` |

Copy the `backups` folder off the server regularly (or give an S3 bucket as
the 3rd argument of the setup).

## Everyday commands

```bash
sudo systemctl status mydnapedia-lims        # is it running?
sudo journalctl -u mydnapedia-lims -n 50     # its last messages
sudo systemctl restart mydnapedia-lims       # restart it
```

## Installing a new version

Unzip the new version and run, from inside its folder:

```bash
sudo bash deploy/update.sh
```

It backs up the data first, swaps the program, and restarts. The data stays.
