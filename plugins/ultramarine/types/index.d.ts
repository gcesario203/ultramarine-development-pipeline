declare module 'claude-code' {
  interface PluginState {
    // True after the user asks for no roleplay: the banner goes with the voice.
    ultramarine: { isPlain: boolean }
  }
}

