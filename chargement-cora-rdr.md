# COR-IPHES Viewer · Reducing the time to the first search result

Meeting on 9 December 2026. **Avellana Digital should only need to deploy the site update once.**

## Selected approach

Avellana Digital will host a scheduled job that builds a searchable catalogue from all COR-IPHES datasets in CORA-RDR. A nightly run is proposed. The Viewer will load the published catalogue at startup so visitors can search for a bone across the whole collection before opening any specimen. It will download the 3D assets when a visitor selects a model.

The job should publish the new catalogue at a stable URL after a complete, validated run. If a rebuild fails, the Viewer should continue serving search results from the last successful run.

## How the Viewer works today

1. **With an empty cache**, the browser calls `/api/dataverses/cor-iphes/contents` to identify the datasets, then requests the latest version of each dataset by DOI. It waits for each response before sending the next request.
2. **For each dataset**, the browser extracts the specimen title and taxonomy and scans `latestVersion.files` for OBJ models. At this stage it downloads only metadata and file listings. It downloads the 3D files when the visitor selects a model.
3. **After processing the last dataset**, the Viewer displays a sorted list of specimens with at least one model. For N datasets, this takes **1 + N sequential requests**. It then builds the anatomical search index from the dataset details already in memory. [Dataverse client](app/public/js/data/dataverseClient.js) · [Search index](app/public/js/ui/search.js)

**On a return visit within 24 hours**, the Viewer can display the cached specimen list. In a new session, it requests the listed datasets’ details again, in parallel, to rebuild the index used to search by bone. [Cache handling](app/public/js/ui/modelController.js)


## Options

- **Run requests in parallel.** The browser would fetch several datasets at a time, then display the list.  
  *Implementation.* In `listDatasets()`, replace the sequential loop with a DOI queue, initially limit concurrency to four requests, and sort the results once the queue is empty.
- **Generate the catalogue on a schedule.** Avellana’s server would rebuild the catalogue every night, even if nobody visits. Alternatively, GitHub Actions could publish it at a fixed external URL.  
  *Implementation.* Schedule the generator with `cron` or GitHub Actions, index `latestVersion.files` using the logic in `buildModelIndex()`, and publish the JSON at the fixed URL once validation succeeds.
- **Refresh the catalogue on the first visit after expiry.** The server would serve the last available catalogue while that visit triggers a background refresh for everyone.  
  *Implementation.* Serve the last valid JSON file and, when its TTL expires, use an interprocess lock to start a single refresh job that replaces the file with an atomic rename.
- **Load models on demand.** The Viewer would list the specimens first and fetch the model list for the selected specimen.  
  *Implementation.* Populate the selector from the paginated `/api/search?q=*&subtree=cor-iphes&type=dataset` endpoint, call `ensureDatasetPrepared(doi)` on selection, and remove the preload of all datasets from `buildSearchIndex()`.
- **Ship a search index with the site.** Visitors could search as soon as the Viewer opens. Each browser would then synchronise changes from CORA-RDR.  
  *Implementation.* Seed IndexedDB with search entries grouped by dataset DOI and their `versionId`, compare remote versions in the background, and apply additions, updates and removals in a transaction after fetching all result pages.
