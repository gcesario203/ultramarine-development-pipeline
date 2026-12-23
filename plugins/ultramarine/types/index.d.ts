declare module 'claude-code' {
  interface PluginState {
    ultramarine: {
      // The user's last "sem roleplay" or "com roleplay"; the drawing goes with the voice.
      roleplay: 'on' | 'off' | null
      isOffInProject: boolean
      newCampaigns: readonly string[]
    }
  }
}
