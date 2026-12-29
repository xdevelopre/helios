# HELIOS — Internal technical foundation

This document records implementation facts for maintainers. It is not public marketing copy.

## Current development base

The current HELIOS 1.0.0 development image was prepared from KDE neon User Edition, based on Ubuntu 24.04 LTS (Noble), with KDE Plasma 6. The current build host reported the following OS identity values:

- ID=neon
- ID_LIKE="ubuntu debian"
- UBUNTU_CODENAME=noble

HELIOS branding, desktop defaults, artwork, boot presentation, installer/live-image configuration and release engineering are project work layered on top of that base. Do not describe the current build as an operating system written from scratch.

## Security note

Removing base-distribution names from public promotional copy does not conceal the underlying software stack from a technical examiner. Package metadata, kernel details, services, repositories and other fingerprints can identify components. Security must come from timely updates, a reduced attack surface, safe defaults, strong permissions and testing — not from hiding names.

## Release status

A GitHub Releases API check on 2026-12-29 returned an empty release list for xdevelopre/helios. No public ISO release was found at that time. The website must not present a downloadable ISO until an actual GitHub Release asset has been selected and published through the HELIOS admin panel.
