# PHASE-066 W-300 — THE ARCHIVE + THE TAG — the evidence envelope (the phase's final archive)

- `../ERP_PLATFORM_PHASE066.zip` (at the repo root — the THIRTY-THIRD
  standing zip): the OA-07 archive — 9,814 entries (COMMIT_HASH first +
  9,813 members = the git-tracked tree at the closure head `c8a68cb8`
  minus the THIRTY-TWO standing zips), 45,337,778 bytes (45.3 MB), FLAT
  (zero directory entries), ZIP_DEFLATED per explicit ZipInfo entry, no
  zip comment, byte-verified 9,813/9,813 against the git blobs.
- `archive-verification-w300.log` — the same-session verification record
  (the build numbers · the byte-verification 9,813/9,813 · the
  cross-archive proof vs the 065 zip [9,551 common — 9,459 identical +
  the 92 differing == the git-modified window `ab159e51..c8a68cb8`
  exactly · the 262 new == the window's 263 git-added files minus the
  065 zip itself, the standing-zip law · 0 retired, the window's zero
  deletions — the W-284 retired-member class disclosed empty] · the
  standing zips 32/32 untouched · the tag ruling).

The THIRTY-TWO standing zips (034_FINAL…065) untouched — أرشفة الأرشيف
ممنوعة. The tag `phase/066` rides this commit (DELIVERY, never
acceptance — تسليم لا قبول). THE PHASE CLOSED — PHASE-066 complete (the
v3.1 first third delivered W-285…W-300; the IFRS compliance family: the
NINE measurement engines + the FIVE disclosure reports + the ten-row
web console): 33 standing archives, PHASE-067 (CR-43) next-eligible
awaiting the owner's dispatch, never auto-started.

## How to re-verify

```bash
# integrity + shape
unzip -t ERP_PLATFORM_PHASE066.zip | tail -1        # No errors detected
unzip -l ERP_PLATFORM_PHASE066.zip | head -4        # COMMIT_HASH first, 1980-01-01
unzip -p  ERP_PLATFORM_PHASE066.zip COMMIT_HASH     # == c8a68cb8e2400d38d3d4fb76751c9580c3d96999
# the law: tracked − standing zips + COMMIT_HASH
git ls-tree -r c8a68cb8 --name-only | wc -l        # 9,845
git ls-tree    c8a68cb8 --name-only | grep -ci zip  # 32 standing zips
unzip -l ERP_PLATFORM_PHASE066.zip | tail -1        # 9,814 files
# byte-verification: extract + compare against the git blobs at the closure head
#   (one `git cat-file --batch` fed `c8a68cb8:<path>` per member, or a
#    `git worktree add <tmp> c8a68cb8` checkout + diff -r) → 9,813/9,813
# the cross-archive window: git diff --name-status ab159e51 c8a68cb8
#   → the 92 differing == M · the 262 new == A − the 065 zip · 0 retired == D
# the standing zips: git cat-file blob <zip>@phase/065 vs the on-disk zip → 32/32
```
