# @7nohe/orqc

Short name for [`@7nohe/openapi-react-query-codegen`](https://www.npmjs.com/package/@7nohe/openapi-react-query-codegen), for running it once without installing:

```bash
npx @7nohe/orqc -i ./petstore.yaml
```

Each version runs exactly the same version of `@7nohe/openapi-react-query-codegen`, so `npx @7nohe/orqc@4.0.0` is `@7nohe/openapi-react-query-codegen@4.0.0`.

In a project, install the main package instead and run its `orqc` command from a `package.json` script (v4 and later; in v3 the command is `openapi-rq`). `npx @7nohe/orqc` in a project would fetch its own copy instead of the version you installed.

```bash
npm install -D @7nohe/openapi-react-query-codegen
```

```json
{ "scripts": { "codegen": "orqc -i ./petstore.yaml" } }
```

Documentation: https://orqc.7nohe.dev
