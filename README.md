# VidLingo

A video-based platform for learning languages through authentic, licensed educational content.

[Open the live platform](https://vidlingo.burlyhummingbird8.chatgpt.site)

## Product features

- Discover videos by learning language, topic and channel.
- Bilingual captions with Vietnamese translations; estimated word highlighting where precise word-level timing is unavailable.
- Separate viewing and focused study modes, adjustable layout and caption preferences.
- Native or authorized embedded playback; timeline controls depend on the source player's capabilities.
- Source attribution and caption provenance.

## Implementation

The project uses JavaScript modules, HTML/CSS, Python data-ingestion and validation tools, and static web deployment. The catalogue keeps original source captions separate from translated tracks. Source timestamps are retained during grouped translation, and validation checks prevent missing segments, corrupted records and unintended source edits.

## Verified release snapshot (31 December 2026, v162)

- 13,017 active source-captioned catalogue records across languages.
- 2,431 records with Vietnamese translations, including 6 partial tracks.
- 80 JavaScript and 62 Python tests passed in the checked release.
- This is an evolving catalogue. Not every video has a translation, precise sync or a rehostable stream.

## Development approach

AI-assisted development, iterative user experience design and data-quality verification. Production keys, user data and third-party media not licensed for redistribution are excluded from this public portfolio.
