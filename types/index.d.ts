declare module 'claude-code' {
  interface PluginState {
    'semantic-highlight': {
      /** The scheme chosen in this session; null for the config's default. */
      scheme: Shaped<string | null>
    }
  }
}
