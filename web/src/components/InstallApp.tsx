import { Download } from 'lucide-react'
import { useState } from 'react'

import { SettingsRowButton } from '@/components/SettingsRows'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { showInstallPrompt, useInstalled } from '@/lib/install'

function instructions() {
  const agent = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1))
    return 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.'
  if (/Android/.test(agent))
    return 'Open the Chrome menu and choose Install and create shortcut or Add to Home screen. Tap Install.'
  if (/Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome/.test(agent))
    return 'In Safari, choose File → Add to Dock, then select Add.'
  if (/Edg\//.test(agent))
    return 'Open the Edge menu, select Apps, then choose Install this site as an app.'
  return 'In Chrome, select the install icon in the address bar or choose Cast, save, and share → Install page as app from the menu.'
}

export function InstallApp({ inSettings = false }: { inSettings?: boolean }) {
  const [help, setHelp] = useState(false)
  const installed = useInstalled()
  if (installed) return null

  async function install() {
    if (!(await showInstallPrompt())) setHelp(true)
  }

  const label = 'Install Climbance'
  return (
    <>
      {inSettings ? (
        <SettingsRowButton label={label} icon={<Download />} onClick={install} />
      ) : (
        <Button variant="ghost" size="compact" className="-ml-2" onClick={install}>
          <Download /> {label}
        </Button>
      )}
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{instructions()}</DialogDescription>
        </DialogContent>
      </Dialog>
    </>
  )
}
