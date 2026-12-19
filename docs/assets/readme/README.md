# README artwork

The English and Korean landing pages share `ascii-readme.svg`, an outlined
presentation of the exact Ignition B banner and `grok` label. Its row labels
match the copyable `<details>` block, including the empty twentieth row.
`node tools/generate-lit-mark.mjs` refreshes those blocks from the repository's
canonical fixture and checks the approved SVG bytes and rows. `--check` does
not write files. The runtime mark still uses its original cell colors and
44×20 banner envelope.

The SVG glyph outlines use JetBrains Mono. Its notice is retained in
`JetBrainsMono-OFL.txt`; no font download is needed to display the image.

`badge-version.svg` is a static local-candidate badge, checked against the
package version. `badge-license.svg` links to this repository's MIT license.
Neither badge reports registry availability or a hosted build result.

The book-open, play and shield-check icons are Lucide artwork from revision
`2bfb9bb1bae5d74f6a9f81640ddd8bccc2c71860`, with the stroke adapted to Signal
Lime. The complete upstream notice is in `Lucide-LICENSE.txt`.

The outlined ASCII mark and the Lucide notices stay outside the npm package.
The version and license badges ship in the package so npmjs can render them.

The landing pages lead with `../cover-motion.webp`, the looping cover:
a terminal in the sunset look with LitGrok's status lines
(SHA-256 `2c08f4527df036989c68be4fd86e30a8bffb84832b9e5ae0087c1e33aae9c216`).
Readers who prefer reduced motion get `../cover-motion-still.webp`, its still
frame (SHA-256 `945576d2e0ad3174a9c4b83e967d5698bd2f3705d10637e24badae168ea81c55`).
The WebP files ship in the package so the npmjs page can load them.

`../showcase/` holds the pictures of the README's "What you see" section and the
guide's "More screens" section: captures of LitGrok's own installer, status line, hooks and `lit adhd` collector,
and four outputs of the extension pack. They are shown on GitHub only and stay
outside the npm package.

`diagrams/` holds the three Tokyo Night drawings in the guide pages
(the install path, the `lit` route, and the core and extensions), each in
English and Korean with a light and a dark PNG. `schematic/` holds the same
route drawn as a small process plant: a looping WebP per language and theme,
plus a still PNG for readers who prefer reduced motion. These drawings stay
outside the npm package; the npm pages under `docs/npm/` do not show them.
