# PHASE-067 W-317 — THE ARCHIVE + THE TAG — the evidence envelope (the phase's final archive)

- `../ERP_PLATFORM_PHASE067.zip` (at the repo root — the THIRTY-FOURTH
  standing zip): the OA-07 archive — 10,155 entries (COMMIT_HASH first +
  10,154 members = the git-tracked tree at the closure head `1c970de7`
  minus the THIRTY-THREE standing zips), 46,741,338 bytes (46.7 MB), FLAT
  (zero directory entries), ZIP_DEFLATED per explicit ZipInfo entry, no
  zip comment, byte-verified 10,154/10,154 against the git blobs.
- `archive-verification-w317.log` — the same-session verification record
  (the build numbers · the byte-verification 10,154/10,154 · the
  cross-archive proof vs the 066 zip [9,813 common — 9,718 identical +
  the 95 differing == the git-modified window `c8a68cb8..1c970de7`
  exactly · the 341 new == the window's 342 git-added files minus the 066
  zip itself — the standing-zip law · 0 retired, the window's zero
  deletions] · the standing zips 33/33 untouched · the tag ruling).

The THIRTY-THREE standing zips (034_FINAL…066) untouched — أرشفة الأرشيف
ممنوعة. The tag `phase/067` rides this commit (DELIVERY, never
acceptance — تسليم لا قبول). THE PHASE CLOSED — PHASE-067 complete (the
v3.1 second third delivered W-301…W-317; the IFRS ownership family: the
SEVEN ownership engines + the contingent consideration + the FIVE
disclosure reports + the seven-row web console + the XBRL layer): 34
standing archives, PHASE-068 (CR-44, the Accrual Engine) next-eligible
awaiting the owner's dispatch, never auto-started — the v3.1 LAST phase.

## How to re-verify

```bash
# integrity + shape
unzip -t ERP_PLATFORM_PHASE067.zip | tail -1        # No errors detected
unzip -l ERP_PLATFORM_PHASE067.zip | head -4        # COMMIT_HASH first, 1980-01-01
unzip -p  ERP_PLATFORM_PHASE067.zip COMMIT_HASH     # == 1c970de7b07257bea00c07c43e82fb2f88c7a1c7
# the law: tracked − standing zips + COMMIT_HASH
git ls-tree -r 1c970de7 --name-only | wc -l         # 10,187
git ls-tree    1c970de7 --name-only | grep -ci zip  # 33 standing zips
unzip -l ERP_PLATFORM_PHASE067.zip | tail -1        # 10,155 files
# byte-verification: extract + compare against the git blobs at the closure head
#   (one `git cat-file --batch` fed `1c970de7:<path>` per member, or a
#    `git worktree add <tmp> 1c970de7` checkout + diff -r) → 10,154/10,154
# the cross-archive window: git diff --name-status c8a68cb8 1c970de7
#   → the 95 differing == M · the 341 new == A − the 066 zip · 0 retired == D
# the standing zips: git cat-file blob <zip>@phase/066 vs the on-disk zip → 33/33
```
