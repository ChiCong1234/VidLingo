# Source examples

These are selected code modules from VidLingo v161; the modules were unchanged by the v162 caption-data-only release. The test import paths are adapted for this standalone directory. The entire platform, user configuration and caption catalogue are not included.

## Run the standalone tests

With Node.js and Python installed, from the repository root:

    node --test word-highlight.test.mjs
    python -m unittest test_mt_batch_core.py

The word timing estimator preserves source text and distinguishes source timing from estimated timing. The Python tests inject fake inference and verify source-aligned translation groups without external calls.
