# Orbit attachment preview check

Date: 2026-09-05

The attachment works. Orbit downloads it instead of showing an inline preview.
No Orbit or bridge code changed in this check.

## Live check

- Opened AIPICK-5 in the existing Factory browser on the cloud runner.
- Clicked `F031-F031-Orbit-proof-9a24914fe8d24ef4e05bb040.png`.
- The browser raised a download event with that filename.
- Orbit showed no error toast.
- The existing authenticated raw-file route returned HTTP 200.
- Content-Type: `image/png`.
- Content-Disposition: `attachment`, with the same filename.
- File size: 117597 bytes.
- PNG header: `89504e470d0a1a0a`.
- SHA-256: `9a24914fe8d24ef4e05bb040938e6c5787bef6d8d6b64d60dcd00f07ebe56f44`.

## Source check

The local Orbit source agrees with the live result:

- `components/attachments/attachment-list.tsx`: the filename calls `handleDownload`, which gets a download URL and opens it. The list has upload, download, and delete controls. It does not render an image preview.
- `lib/aws/s3.ts:71`: `presignDownload` sets `ResponseContentDisposition` to `attachment`.
- `lib/attachments-core.ts:181`: the download checks access and READY status before it gets that URL.

## What this means

The bridge sent a valid image through Orbit's existing upload control. Orbit controls how that file appears and opens. The bridge does not add an inline preview.

Clicking the file from Orbit in a local browser downloads it to that local browser. Clicking it inside the cloud browser downloads it on the cloud runner. That can look like nothing happened in the remote view.

The user asked to leave Orbit code and UI unchanged. An Orbit preview change is outside this check. A separate check could test whether Orbit's existing rich-text editor supports an image embed on issues or comments, without a code change. This check did not edit the issue or test an embed.

## Check records

- SSM read-only page inspection: `e7bed838-5fe1-47e6-9e50-86712ed29e23`, Success.
- SSM click and file response check: `072fa726-e56d-42e2-a031-e326e489d6e7`, Success.

No password, cookie, token, or signed URL was printed or stored.
