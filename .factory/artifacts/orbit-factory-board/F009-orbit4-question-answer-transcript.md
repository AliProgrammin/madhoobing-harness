# ORBIT-4 F009: local CLI transcript — ask a question, list it, answer it, refusal on TEXT

Local run on http://localhost:3200 against the local orbit database (production build with the
Comment.kind / answeredAt / issue.answer change). Token scoped issues:write + issues:read.
Fresh issue ENG-172 in project ENG (local Main workspace).

## 1. ask a question on ENG-172 (--kind QUESTION)

```bash
$ orbit issue.comment --key ENG-172 --body "What E2E test covers the login redirect after MFA?" --kind QUESTION
{
  "ok": true
}
```

## 2. list comments — QUESTION kind, answeredAt null

```bash
$ orbit issue.comments --key ENG-172
[
  {
    "id": "cmtlzx5l7002llvtdmpdgv0fh",
    "body": "What E2E test covers the login redirect after MFA?",
    "authorName": "Admin",
    "kind": "QUESTION",
    "answeredAt": null,
    "createdAt": "2026-09-03T20:47:01.003Z"
  }
]
```


## 3. answer the question comment (id from step 2)

```bash
$ orbit issue.answer --comment-id cmtlzx5l7002llvtdmpdgv0fh
{
  "ok": true
}
```

## 4. list comments again — the QUESTION now shows answeredAt set

```bash
$ orbit issue.comments --key ENG-172
[
  {
    "id": "cmtlzx5l7002llvtdmpdgv0fh",
    "body": "What E2E test covers the login redirect after MFA?",
    "authorName": "Admin",
    "kind": "QUESTION",
    "answeredAt": "2026-09-03T20:47:01.306Z",
    "createdAt": "2026-09-03T20:47:01.003Z"
  }
]
```

## 5. add a plain TEXT comment (no --kind)

```bash
$ orbit issue.comment --key ENG-172 --body "Just noting the CI run passed (plain remark, not a question)."
{
  "ok": true
}
```

## 6. attempt to answer the TEXT comment — refused

```bash
$ orbit issue.answer --comment-id cmtlzx5z10033lvtdhuxi0hvn
Only question comments can be answered.
```

