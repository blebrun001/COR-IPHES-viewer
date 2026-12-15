# COR-IPHES 3D Viewer

Static Three.js viewer for the COR-IPHES osteological collection on [CORA-RDR](https://dataverse.csuc.cat). It provides catalogue search, taxonomy filters, 3D model inspection, measurements and comparison. The interface is available in English, Spanish, French and Catalan.

## Run locally

Requires Node.js 20+ for tests and catalogue generation, and a modern WebGL 2 browser. Serve the repository over HTTP; no build or dependency installation is required for the viewer:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/> to access the viewer (or go directly to <http://localhost:8000/app/>). Internet access is required for Three.js, CORA-RDR and external fonts. CORA-RDR may restrict browser requests through CORS; see the relay configuration below.

## Architecture

- `app/`: viewer, ES modules, styles, translations and published catalogue.
- `app/public/data/catalogue.json`: search index loaded at startup; model details and assets are fetched on selection.
- `scripts/build-catalogue.mjs`: rebuilds the catalogue from CORA-RDR and OLS UBERON terms.
- `cloudflare/`: read-only CORA-RDR relay for GitHub Pages.
- `tests/`: Node.js tests for catalogue generation, validation and relay restrictions.

## Tests and catalogue

```sh
npm test
node scripts/build-catalogue.mjs app/public/data/catalogue.json
```

Catalogue generation requires access to `dataverse.csuc.cat` and `www.ebi.ac.uk`. It validates the result before replacing the existing file.

## Deployment

[GitHub Pages](https://blebrun001.github.io/COR-IPHES-viewer/) deploys `app/` from `main`. The Pages workflow runs tests, rebuilds the catalogue and injects the `CORA_RELAY_URL` Actions variable into the viewer. It runs on pushes to `main`, manually and daily at 03:17 UTC. A separate workflow builds the catalogue from `test` daily at 02:17 UTC and stores it as an Actions artifact.

For relay setup, catalogue operations and deployment checks, see [CATALOGUE-DEPLOIEMENT.md](CATALOGUE-DEPLOIEMENT.md).

## License

[GNU GPL v3](LICENSE).
