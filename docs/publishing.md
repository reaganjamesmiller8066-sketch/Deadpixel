# Publish DEADPIXEL

DEADPIXEL needs a web service for the site and API and a second web service for game files. The local address only works on your computer.

## Hosting with Render

1. Put the project source in a Git repository and connect it to Render. Keep local data, environment files and generated folders out of the repository.
2. Create a Node web service for the main site. Use `npm ci && npm run build` as the build command and `npm start` as the start command.
3. Create a second Node web service from the same repository for games. Use the same build command and `npm run start:games` as the start command.
4. Configure the existing Firebase and R2 services described in the README. Set `APP_ORIGIN` to the main site address and `GAME_ORIGIN` to the game service address. Set `DATA_MODE=firebase` and `STORAGE_MODE=r2`. Use the host's assigned port for each service. The game service uses `GAME_PORT` if set, otherwise `PORT`.
5. Seed the catalog once with `npm run seed` in the main service environment. Register and verify your account on the hosted site, then use the existing owner setup command from the README.

Render provides a public address for each web service. See the [Render Node guide](https://render.com/docs/deploy-node-express-app) and [web service documentation](https://render.com/docs/web-services).

## Move your uploaded games

On the computer with the local catalog, run

    npm run export:games

The command prints the folder containing `games.json`, ZIPs and artwork. It exports published uploaded games. Built in games are seeded separately. External links, drafts, accounts and play history are outside this export.

Copy the export folder to the environment that runs the hosted app. From that environment, run

    npm run import:games -- path/to/games.json --publish

Omit `--publish` to import as drafts. Existing slugs are skipped. Review any failures printed by the command. The hosted app uses its configured database and storage for the import.

## Add games after launch

Open **Admin → Games → Bulk import**, select several HTML5 ZIPs, review their titles and slugs, and choose a category. The default is drafts. Select **Publish after import** to publish immediately.

For a batch prepared by a collaborator, use `npm run import:games -- path/to/games.json` in the configured app environment. A manifest can include optional artwork and WebGL packages. See [the example manifest](bulk-games.example.json). Render also offers a service shell for running commands in the service environment. See [Render shell access](https://render.com/docs/ssh).

## Generated sites

The homepage's **Generate a random site** button creates a shareable page with a theme and a selection of published games. The URL stores the seed. The selection can change when the published catalog changes.
