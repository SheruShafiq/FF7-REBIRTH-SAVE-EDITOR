# Reporting a security problem

Please do not describe a security problem in a public issue.

Use **Report a vulnerability** on the [Security page](https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR/security) of this
repository. Only the maintainer can read it. If that button is missing, open an issue that only says you want to report a
security problem, without details, and you will be told where to send them.

Helpful to include: the version, whether it is the Windows app or the website, and the steps that show the problem.

Only the newest version gets fixes.

## Checking a download

Installers are built by GitHub Actions from this repository. Each release lists the SHA-256 of its installer, and with the
[GitHub CLI](https://cli.github.com) you can check where it was built:

```
gh attestation verify FF7-Rebirth-Save-Editor-<version>-x64-Setup.exe --repo SheruShafiq/FF7-REBIRTH-SAVE-EDITOR
```

The installer is not signed, so Windows SmartScreen shows a warning the first time.
