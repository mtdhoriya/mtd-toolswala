# MTD Tools Wala

Static image and PDF tools for the root of the GitHub Pages project site. The existing Blogger site is separate and requires no Blogger access to run this GitHub project.

## Run locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/ in a current browser. No API key, backend, package install, or build step is required. PDF operations load the version-pinned PDF-Lib script from this repository. Image tools work without that library. Nothing uploads the input files.

## Supported tools

- Compress and resize a JPG, PNG or WebP to WebP with a best-effort size target, or keep the original if it already meets the target and the generated output is no smaller.
- Convert JPG, PNG or WebP to JPG, PNG or WebP; images can be capped at 4,096 px on the longest edge.
- Pack images into A4 PDF pages with user-defined ordering.
- Merge PDFs or extract selected page numbers and ranges. Do not use for preserving digital signatures or interactive form behavior.

Former placeholder tools (PDF-to-Word, PDF compression and PDF-to-JPG) are not advertised. Prior image and merge URLs redirect to the corresponding tools. No update to the live Blogger site or deployment setup is part of this change.

## Quick checks

1. Search "merge" and confirm only Merge PDFs is shown; clear the search and choose Image.
2. Upload a photo to Compress & Resize Image; compare original and output sizes and open the downloaded WebP.
3. Convert a PNG to JPG and view the JPG; make a two-image PDF and check both pages.
4. Merge two PDFs in reversed order; extract pages in a non-sequential order and open the result.
5. Try an out-of-range PDF page and confirm an error appears with no download. Check for horizontal overflow on a 390 px mobile viewport.

PDF-Lib 1.17.1 is provided under the [MIT license](assets/vendor/PDF-LIB-LICENSE.md).
