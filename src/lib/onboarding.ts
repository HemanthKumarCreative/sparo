/** API default display name for new riders: `Rider <last4>`. */
export const isDefaultDisplayName = (name: string) =>
  /^Rider \d{4}$/.test(name.trim())

export const needsOnboarding = (profile: { display_name: string }) =>
  isDefaultDisplayName(profile.display_name)
