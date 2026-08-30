# Documentation

| File | What it is for |
|---|---|
| [PROGRESS.md](PROGRESS.md) | What is built, what is not, the three roles and what each can do. Start here |
| [owner-checklist.md](owner-checklist.md) | The steps only the owner can do — short, because the panel did most of them |
| [testing.md](testing.md) | What is tested, and the longer list of what is not |
| [brand-rules.md](brand-rules.md) | **Important.** The logo and the loader — the same ones in every project |
| [privacy-rules.md](privacy-rules.md) | Nothing about this project leaves this machine |

## Running it

```
npm install
cp .env.example .env.local     # then fill it in
npm run dev                    # http://localhost:3200
```

Port 3200 rather than 3000 or 3100, so the website, the panel and this can all
be open together.
