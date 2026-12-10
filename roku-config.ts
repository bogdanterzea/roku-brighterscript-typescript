import { RokuConfig } from "@roku-sdk/rsg-ts/roku-config";

// The BrighterScript half is compiled by `bsc` into build/pkg (see bsconfig.json);
// rk copies that folder into the package as-is and adds the TypeScript bundle on top.
const configuration: RokuConfig = {
    app: {
        entryPoint: "src/index.ts",
        staticAssetsDir: "build/pkg",
        images: {
            convertToWebp: true,
            generateHd: true
        },
        logger: {
            baseLogLevel: "INFO",
            currentLogLevel: "INFO"
        }
    }
};

export default configuration;
