# Security Policy

## Reporting a Vulnerability

If you discover a security issue in FlowForge, please report it privately to the repository maintainer before opening a public issue.

## Scope & Local Development Notes

- Use only synthetic data and locally generated secrets for development and testing.
- Never commit `.env` files, private keys, or live credentials.
- All webhook and external integration endpoints should be validated against tenant allowlists and tested against local mock servers in offline environments.
