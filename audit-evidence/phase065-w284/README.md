# PHASE-065 W-284 — THE ARCHIVE + THE TAG — the evidence envelope (the program's final archive)

- `../ERP_PLATFORM_PHASE065.zip` (at the repo root — the THIRTY-SECOND
  standing zip): the OA-07 archive — 9,552 entries (COMMIT_HASH first +
  9,551 members = the git-tracked tree at the closure head `ab159e51`
  minus the THIRTY-ONE standing zips), 44,091,954 bytes (44.1 MB), FLAT
  (zero directory entries), ZIP_DEFLATED per explicit ZipInfo entry, no
  zip comment, byte-verified 9,551/9,551 against the git blobs.
- `archive-verification-w284.log` — the same-session verification record
  (the build numbers · the byte-verification 9,551/9,551 · the
  cross-archive proof vs the 064 zip [9,261 common — 9,161 identical +
  the 100 differing == the git-modified window `bc1021e9..ab159e51`
  exactly · the 290 new == the window's 291 git-added files minus the
  064 zip itself, the standing-zip law · 1 retired, disclosed: the
  W-278 legal-page consolidation] · the standing zips 31/31 untouched ·
  the tag ruling).

The THIRTY-ONE standing zips (034_FINAL…064) untouched — أرشفة الأرشيف
ممنوعة. The tag `phase/065` rides this commit (DELIVERY, never
acceptance — تسليم لا قبول). THE PROGRAM CLOSED — this is the final
program archive: 32 standing archives, Blueprint v3.0 complete 31/31.

## How to re-verify

```bash
# integrity + shape
unzip -t ERP_PLATFORM_PHASE065.zip | tail -1        # No errors detected
unzip -l ERP_PLATFORM_PHASE065.zip | head -4        # COMMIT_HASH first, 1980-01-01
unzip -p  ERP_PLATFORM_PHASE065.zip COMMIT_HASH     # == ab159e516912cc4e6a48e51167858719e2d576ef
# the law: tracked − standing zips + COMMIT_HASH
git ls-tree -r ab159e51 --name-only | wc -l        # 9,582
git ls-tree    ab159e51 --name-only | grep -ci zip  # 31 standing zips
unzip -l ERP_PLATFORM_PHASE065.zip | tail -1        # 9,552 files
# byte-verification: extract + compare against the git blobs at the closure head
#   (one `git cat-file --batch` fed `ab159e51:<path>` per member, or a
#    `git worktree add <tmp> ab159e51` checkout + diff -r) → 9,551/9,551
# the cross-archive window: git diff --name-status bc1021e9 ab159e51
#   → the 100 differing == M · the 290 new == A − the 064 zip · 1 retired == D
# the standing zips: git cat-file blob <zip>@phase/064 vs the on-disk zip → 31/31
```
