# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## What is signed

The Windows release files of BioPad: the installer (`BioPad_x.y.z_x64-setup.exe`), the MSI package and `BioPad-portable.exe`.
They are built by GitHub Actions ([`.github/workflows/build.yml`](.github/workflows/build.yml)) from the source code in this public repository, then sent to SignPath for signing. Nothing is signed from a developer's own computer.

## Team roles

| Role | Who |
|---|---|
| Committers and reviewers | [Talha Barnar](https://github.com/talhabarnar) |
| Approvers (approve each signing request) | [Talha Barnar](https://github.com/talhabarnar) |

All team members use multi-factor authentication on GitHub and SignPath.

## Privacy

BioPad does not send any data anywhere. It does not collect usage statistics, does not phone home and does not check for updates by itself. Files you open stay on your computer. The optional *Deep check* runs compilers that are already installed on your own computer.

## Third-party components

BioPad bundles open-source libraries (Tauri, CodeMirror, tree-sitter grammars). They keep their own licenses. Only BioPad's own files are signed with this certificate.
