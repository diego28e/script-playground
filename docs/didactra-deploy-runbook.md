# Runbook: deploy Didactra's latest commit to production

Moves the latest **committed** code of Didactra (`16-didactra`) to the Oracle Ampere server, where it runs as the
containers `tutor-worker` and `tutor-web` behind `https://board.academiadelcodigo.com`. The full reference is
`16-didactra/infra/ampere/README.md`; this is the short path for an update.

> **Once the pipeline is set up, deploy from GitHub instead:** Actions ▸ deploy ▸ Run workflow in
> `intellectif/didactra` (`16-didactra/infra/ampere/deploy/README.md`). This runbook stays for a commit from before
> the pipeline, or when GitHub can't be used. Before using it then, hold the server's agent: `touch
> ~/didactra/deploy/paused` in Window B, and `rm ~/didactra/deploy/paused` after step 5.

- **Time:** about 10 minutes. The build takes 1 to 5 minutes (longer when `pnpm-lock.yaml` changed).
- **What is sent:** the commit at `HEAD` of `16-didactra`. Uncommitted files stay on your PC.
- **What is kept:** the keys (`~/didactra/.env`) and the lessons (the `didactra-results` volume).
- **When:** not during a lesson. The worker gets 60 s to end a sentence, then stops.

You use **two Git Bash windows**:

| Window | What it is | Used for |
|---|---|---|
| **A** | Git Bash on your PC, in `16-didactra` | sending the code |
| **B** | Git Bash logged in to the server over SSH | checking, building, starting |

A variable (`KEY`, `SHA`) lives only in the window where you set it. If you close a window, set it again.

## Step 1. Open Window B and check that no lesson is running

**Git Bash on your PC, a new window.** This logs you in to the server:

```bash
cd ~/Documents/01-OCW/OCW-IT/IT/Oracle/ssh-keys-from-oracle-server-diego28e
ssh -i "./ssh-key-2026-01-20.key" ubuntu@149.130.186.62
```

The prompt changes to `ubuntu@…`. This window is now **Window B**, on the server.

**Window B, server folder `~`:**

```bash
cd ~
docker inspect tutor-worker --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
docker exec tutor-worker sh -c 'find results/tutor -maxdepth 2 -name session.jsonl -mmin -5'
df -h / | tail -1
```

- The first line is the commit running now (`…/src-<commit>/infra/ampere`). Write it down: it is the one to go back to.
- The second command should print **nothing**. A path means a lesson is going on: wait for it to end.
- The last line should show at least 10 GB free (`Avail`).

## Step 2. Send the code

**Window A: Git Bash on your PC, a new window, folder `16-didactra`:**

```bash
cd ~/Documents/Intellectif/IT-for-Intellectif/16-didactra
KEY=~/Documents/01-OCW/OCW-IT/IT/Oracle/ssh-keys-from-oracle-server-diego28e/ssh-key-2026-01-20.key
git log -1 --oneline
```

Check that the line is the commit you mean to deploy. Then, in the **same Window A**:

```bash
SHA=$(git rev-parse --short HEAD); echo "$SHA"
git -c core.autocrlf=false -c core.eol=lf archive --format=tar HEAD | ssh -i "$KEY" ubuntu@149.130.186.62 "mkdir -p ~/didactra/src-$SHA && tar -x -C ~/didactra/src-$SHA"
```

The first line prints the commit's id (7 characters). The second prints nothing when it works.

## Step 3. Check that it arrived

**Window B, server folder `~`.** Put the id that step 2 printed in place of `PUT_THE_ID_HERE`:

```bash
cd ~
SHA=PUT_THE_ID_HERE
ls ~/didactra/src-$SHA/infra/ampere ~/didactra/src-$SHA/patches
```

Expect `compose.yaml`, `Dockerfile` and `nginx`, then the `.patch` files.

## Step 4. Build and start

**Window B (the same one as step 3, so `SHA` is set), server folder `~/didactra/src-<commit>`:**

```bash
cd ~/didactra/src-$SHA && pwd
docker compose -f infra/ampere/compose.yaml up -d --build
```

`pwd` must print `/home/ubuntu/didactra/src-<commit>` with the new id. If it prints `/home/ubuntu/didactra/src-`,
`SHA` isn't set in this window: run step 3's `SHA=` line again.

## Step 5. Check it

**Window B, server folder `~/didactra/src-<commit>`.** Wait a minute after step 4 ends, then:

```bash
cd ~/didactra/src-$SHA
docker compose -f infra/ampere/compose.yaml ps
docker inspect tutor-worker --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}} {{.Created}}'
docker logs tutor-worker 2>&1 | grep -m1 'registered worker' | grep -oE '"agentName":"[^"]*"|"region":"[^"]*"'
docker logs tutor-web 2>&1 | tail -2
curl -s -o /dev/null -w '%{http_code}\n' https://board.academiadelcodigo.com/
docker stats --no-stream tutor-worker tutor-web
```

| Expect | Meaning |
|---|---|
| `tutor-worker` and `tutor-web` `Up`, `tutor-web` `(healthy)` | both containers started |
| `/home/ubuntu/didactra/src-<new id>/infra/ampere` and the time of a moment ago | the new commit is the one running |
| `"agentName":"didactra"` and a region | the worker registered with LiveKit |
| a line ending `for the platform, as https://board.academiadelcodigo.com; the built page` | platform mode, built page |
| `401` | right: the page opens only through a launch from the platform |
| `tutor-web` near 200 MB, `tutor-worker` under 1 GB | memory as usual |

## Step 6. Try it

**Your browser:** on the platform, signed in as an admin, open "Learn on the whiteboard" on a skill. The board loads
and the tutor speaks.

Then type `exit` in Window B.

## If a check fails

Don't run anything else: paste the output. Every earlier commit is still on the server as `~/didactra/src-<commit>`,
and step 4 run in the folder you wrote down in step 1 puts that commit back.

## When more is needed than this

- **A new key:** a commit that adds a name to `16-didactra/infra/ampere/.env.example` needs that line in the
  server's `~/didactra/.env` before step 4.
- **nginx or the domain:** a commit that changes `infra/ampere/nginx/board.conf` needs the README's "The public
  address" steps.
- **Disk:** each deploy leaves a `src-<commit>` folder (about 30 MB) and an old image. Clean-up is a separate task.
