/**
 * Local build flag for the personal fork.
 *
 * This checkout is built and installed over `/Applications/Pond.app` by hand.
 * `electron-builder.yml` still publishes to raphaelsalaja/pond, and the build is
 * unsigned because there is no paid Apple Developer ID, so electron-updater
 * cannot verify or install its own updates. If it did, it would replace this
 * build with the official release and silently delete the local fixes.
 *
 * Set this to true only after the fork publishes its own signed, notarized
 * releases and `publish` points at the fork.
 */
export const UPDATES_ENABLED = false;
