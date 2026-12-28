const key = (lab: string) => `climb.lab.goal-folded.${lab}`

export function goalFolded(lab: string): boolean {
  try {
    return localStorage.getItem(key(lab)) !== null
  } catch {
    return false
  }
}

export function keepGoalFolded(lab: string, folded: boolean) {
  try {
    if (folded) localStorage.setItem(key(lab), 'yes')
    else localStorage.removeItem(key(lab))
  } catch {
    // the choice lasts until the page is left
  }
}
