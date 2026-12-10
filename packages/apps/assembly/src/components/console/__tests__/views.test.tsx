import {
  AccessView,
  ConsoleView,
  DappView,
  ErrorNotice,
  IdentityView,
  MainBreakerView,
  ManifestBar,
  ManifestSetup,
  OverviewView,
  ToastView,
} from '@eveworld/ui-components'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

const noop = () => {}

describe('MainBreakerView', () => {
  it('gives writers Power off while on, behind a hold', () => {
    const html = renderToStaticMarkup(
      <MainBreakerView on writable locked={false} onSwitch={noop} />,
    )
    expect(html).toContain('Power off')
    expect(html).not.toContain('role="alertdialog"')
  })

  it('gives writers a one-click Power on while off', () => {
    const html = renderToStaticMarkup(
      <MainBreakerView on={false} writable locked={false} onSwitch={noop} />,
    )
    expect(html).toContain('Power on')
    expect(html).toContain('pbtn hot')
  })

  it('disables Power on and says why when it would trip', () => {
    const html = renderToStaticMarkup(
      <MainBreakerView
        on={false}
        writable
        locked={false}
        onSwitch={noop}
        powerOnNote={{ text: 'Not enough generation', blocks: true }}
      />,
    )
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Power on/)
    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1]
    expect(describedBy).toBeDefined()
    expect(html).toContain(`id="${describedBy}" class="pbtn-why blocks"`)
    expect(html).toContain('Not enough generation')
  })

  it('keeps Power on enabled under a warning that does not block', () => {
    const html = renderToStaticMarkup(
      <MainBreakerView
        on={false}
        writable
        locked={false}
        onSwitch={noop}
        powerOnNote={{ text: 'No generator', blocks: false }}
      />,
    )
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Power on/)
    expect(html).toContain('No generator')
  })

  it('gives read-only viewers nothing', () => {
    expect(
      renderToStaticMarkup(
        <MainBreakerView on writable={false} locked={false} onSwitch={noop} />,
      ),
    ).toBe('')
  })
})

describe('IdentityView', () => {
  const props = {
    assemblyId: '1',
    name: null,
    lamp: { state: 'on' as const, label: 'Online' },
    groups: [[{ label: 'Shell', value: 'Oro' }]],
  }

  it('shows the status tag and the grid state', () => {
    const html = renderToStaticMarkup(<IdentityView {...props} />)
    expect(html).toContain('Status')
    expect(html).toContain('Online')
    expect(html).toContain('data-state="on"')
  })

  it('names an unnamed Assembly and links the dapp', () => {
    const html = renderToStaticMarkup(
      <IdentityView
        {...props}
        dapp={{ label: 'example.com', href: 'https://example.com/' }}
      />,
    )
    expect(html).toContain('Unnamed Assembly')
    expect(html).toContain('href="https://example.com/"')
  })

  it('draws each group of rows', () => {
    const html = renderToStaticMarkup(
      <IdentityView
        {...props}
        groups={[
          [{ label: 'Shell', value: 'Oro' }],
          [{ label: 'Fuel', value: '62%' }],
        ]}
      />,
    )
    expect(html.match(/<dl/g)).toHaveLength(2)
    expect(html).toContain('62%')
  })
})

describe('ToastView', () => {
  it('renders nothing but the live region without a toast', () => {
    expect(
      renderToStaticMarkup(<ToastView toast={null} onDismiss={noop} />),
    ).toBe('<div class="gc-toast-host" role="status" aria-live="polite"></div>')
  })

  it('has no dismiss while sending', () => {
    const html = renderToStaticMarkup(
      <ToastView
        toast={{ id: 1, kind: 'sending', title: 'Adding Oro' }}
        onDismiss={noop}
      />,
    )
    expect(html).toContain('Adding Oro')
    expect(html).not.toContain('aria-label="Dismiss"')
  })

  it('links a done transaction', () => {
    const html = renderToStaticMarkup(
      <ToastView
        toast={{
          id: 2,
          kind: 'done',
          title: 'Oro added as a controller',
          digest: '8Kx2…qm4T',
          href: 'https://suiscan.xyz/testnet/tx/8Kx2',
        }}
        onDismiss={noop}
      />,
    )
    expect(html).toContain('href="https://suiscan.xyz/testnet/tx/8Kx2"')
    expect(html).toContain('aria-label="Dismiss"')
  })

  it('announces a failure assertively, once, with Show details for a raw error', () => {
    const html = renderToStaticMarkup(
      <ToastView
        toast={{
          id: 3,
          kind: 'failed',
          title: "Couldn't add Oro",
          detail: 'The chain rejected the transaction.',
          raw: 'MoveAbort(…)',
        }}
        onDismiss={noop}
      />,
    )
    expect(html).toContain('aria-live="assertive"')
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('Show details')
    expect(html).not.toContain('MoveAbort')
  })
})

describe('OverviewView', () => {
  it('says when there is no power grid', () => {
    expect(
      renderToStaticMarkup(
        <OverviewView grid={null} sections={[]} action={null} />,
      ),
    ).toContain('This Assembly has no power grid.')
  })

  const grid = {
    readouts: {
      outputMw: '15',
      drawMw: '3.35',
      headroomMw: '11.65',
      hasOutput: true,
      gaugePercent: 22,
    },
    fuel: {
      fraction: 0.62,
      low: false,
      amount: '620',
      capacity: '1,000',
      timeRemaining: '38h 19m',
      settledAgo: '14 min ago',
    },
  }

  it('shows power, fuel and the action slot, with sections closed', () => {
    const html = renderToStaticMarkup(
      <OverviewView
        grid={grid}
        action={<button type="button">Power off</button>}
        sections={[
          {
            id: 's1',
            name: 'Section 1',
            total: 4,
            online: 3,
            offline: 1,
            mw: '1.4',
            segments: [true, true, true, false],
            modules: [{ id: 'm', name: 'Refinery', code: '#1', value: '1 MW' }],
          },
        ]}
      />,
    )
    expect(html).toContain('Δ 11.65')
    expect(html).toContain('620/1,000')
    expect(html).toContain('Power off')
    expect(html).toContain('3 online')
    expect(html).toContain('1 offline')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('Refinery')
  })

  it('fills exact fuel fractions without an extra half segment', () => {
    const html = renderToStaticMarkup(
      <OverviewView
        grid={{ ...grid, fuel: { ...grid.fuel, fraction: 0.3 } }}
        sections={[]}
        action={null}
      />,
    )
    expect(html.match(/<i class="f">/g)).toHaveLength(3)
    expect(html).not.toContain('<i class="h">')
  })

  it('shows any fuel at all as at least half a segment', () => {
    const html = renderToStaticMarkup(
      <OverviewView
        grid={{ ...grid, fuel: { ...grid.fuel, fraction: 0.001 } }}
        sections={[]}
        action={null}
      />,
    )
    expect(html).toContain('<i class="h">')
  })
})

describe('DappView', () => {
  it('loads an https dapp, and explains why another is not shown', () => {
    expect(
      renderToStaticMarkup(
        <DappView host="example.com" src="https://example.com/?itemId=1" />,
      ),
    ).toContain('<iframe')
    expect(
      renderToStaticMarkup(<DappView host="example.com" src={null} />),
    ).toContain('Only https dapps on another site can be shown here.')
    expect(renderToStaticMarkup(<DappView host={null} src={null} />)).toContain(
      'No dapp',
    )
  })
})

describe('DappView banner', () => {
  it('loads the dapp and warns that it is outside EVE Frontier', () => {
    const html = renderToStaticMarkup(
      <DappView host="example.com" src="https://example.com/" />,
    )
    expect(html).toContain('outside of EVE Frontier')
    expect(html).toContain('<iframe')
    expect(html).not.toContain('offline')
  })
})

describe('AccessView', () => {
  const add = {
    open: false,
    onOpen: noop,
    onClose: noop,
    searchOn: false,
    value: '',
    onChange: noop,
    error: null,
    picked: null,
    search: null,
    directoryError: false,
    canSubmit: false,
    onSubmit: noop,
  }

  it('has no Remove on the shell row', () => {
    const html = renderToStaticMarkup(
      <AccessView
        rows={[
          {
            key: 's',
            name: 'Oro',
            isShell: true,
            isYou: true,
            address: '0x1…2',
          },
        ]}
        loading={false}
        locked={false}
        add={add}
      />,
    )
    expect(html).toContain('Shell')
    expect(html).not.toContain('Remove')
  })

  it('offers Remove on other rows', () => {
    const html = renderToStaticMarkup(
      <AccessView
        rows={[
          {
            key: 'c',
            name: 'Vex',
            isShell: false,
            isYou: false,
            address: '0x3…4',
            onRemove: noop,
          },
        ]}
        loading={false}
        locked={false}
        add={add}
      />,
    )
    expect(html).toContain('Remove')
  })

  it('lists nothing while the list is unknown, and says why', () => {
    const view = (loading: boolean) =>
      renderToStaticMarkup(
        <AccessView rows={null} loading={loading} locked={false} add={add} />,
      )
    expect(view(true)).toContain('Loading controllers…')
    expect(view(false)).toContain('Couldn&#x27;t load controllers.')
    expect(view(false)).not.toContain('Remove')
  })

  it('says once that the characters could not be loaded', () => {
    const html = renderToStaticMarkup(
      <AccessView
        rows={[]}
        loading={false}
        locked={false}
        add={{
          ...add,
          open: true,
          directoryError: true,
          search: { status: 'error', candidates: [] },
        }}
      />,
    )
    expect(html.split('Could not load characters.')).toHaveLength(2)
  })

  it('has no add form for a read-only list', () => {
    const html = renderToStaticMarkup(
      <AccessView rows={[]} loading={false} locked={false} add={null} />,
    )
    expect(html).not.toContain('Add controller')
  })
})

describe('ConsoleView', () => {
  const frame = { roleChip: null, wallet: null, onConnect: noop }

  it('shows the note in place of the body', () => {
    const html = renderToStaticMarkup(
      <ConsoleView {...frame} note="Reading the Assembly…" />,
    )
    expect(html).toContain('Reading the Assembly…')
    expect(html).toContain('Connect wallet')
    expect(html).not.toContain('role="tablist"')
  })

  it('labels Connect as an install link when given one', () => {
    const html = renderToStaticMarkup(
      <ConsoleView
        {...frame}
        connectLabel="Install EVE Vault"
        connectTitle="EVE Vault is not installed: opens its download page"
        note=""
      />,
    )
    expect(html).toContain('Install EVE Vault')
    expect(html).toContain('title="EVE Vault is not installed')
    expect(html).not.toContain('Connect wallet')
  })

  it('draws a tab for each tab given, with the active one selected', () => {
    const html = renderToStaticMarkup(
      <ConsoleView
        {...frame}
        tabs={['overview', 'settings']}
        active="settings"
        onSelectTab={noop}
        locked
      />,
    )
    expect(html.match(/role="tab"/g)).toHaveLength(2)
    expect(html).toContain('aria-selected="true"')
    expect(html).toContain('Transaction in flight')
  })
})

describe('ErrorNotice', () => {
  it('shows the message as an alert in the console frame', () => {
    const html = renderToStaticMarkup(
      <ErrorNotice message="Anomaly detected" />,
    )
    expect(html).toContain('class="gc"')
    expect(html).toContain('role="alert"')
    expect(html).toContain('Something went wrong')
    expect(html).toContain('Anomaly detected')
  })
})

describe('ManifestSetup', () => {
  it('offers attach and create while nothing is attached', () => {
    const html = renderToStaticMarkup(
      <ManifestSetup
        locked={false}
        data={{ step: 'empty', onAttach: noop, onCreate: noop }}
      />,
    )
    expect(html).toContain('No manifest attached')
    expect(html).toContain('>Attach</button>')
    expect(html).toContain('>Create new</button>')
  })

  it('gives a controller a note and no buttons', () => {
    const html = renderToStaticMarkup(
      <ManifestSetup locked={false} data={{ step: 'empty' }} />,
    )
    expect(html).toContain('No manifest attached')
    expect(html).not.toContain('Create new')
  })

  it('lists the shell’s manifests and where they are already attached', () => {
    const html = renderToStaticMarkup(
      <ManifestSetup
        locked={false}
        data={{
          step: 'pick',
          onBack: noop,
          options: [
            { id: '1', name: 'Dock staff', controllers: 2, onPick: noop },
            {
              id: '2',
              name: 'Night watch',
              controllers: 1,
              alsoOn: 'Ember Relay',
              onPick: noop,
            },
          ],
        }}
      />,
    )
    expect(html).toContain('Dock staff')
    expect(html).toContain('2 controllers')
    expect(html).toContain('1 controller · also on Ember Relay')
  })

  it('marks a manifest the shell is only listed on as read-only', () => {
    const html = renderToStaticMarkup(
      <ManifestSetup
        locked={false}
        data={{
          step: 'pick',
          onBack: noop,
          options: [
            {
              id: '0xfeed',
              name: 'Tribe members',
              controllers: 4,
              listedOnly: true,
              onPick: noop,
            },
          ],
        }}
      />,
    )
    expect(html).toContain('4 controllers · listed · read-only')
  })

  it('only creates together with attaching', () => {
    const html = renderToStaticMarkup(
      <ManifestSetup
        locked={false}
        data={{
          step: 'create',
          name: '',
          onName: noop,
          error: null,
          canSubmit: false,
          onSubmit: noop,
          onBack: noop,
        }}
      />,
    )
    expect(html).toContain('Create manifest')
    expect(html).toContain('attached to this assembly')
    expect(html).toContain('two transactions')
    expect(html).toContain('>Create</button>')
    expect(html).not.toContain('Create only')
  })
})

describe('ManifestBar', () => {
  const bar = {
    name: 'Kestrel crew',
    assemblyName: 'Halcyon Anchor',
    locked: false,
    confirming: false,
    onCancelDetach: noop,
    onDetach: noop,
  }

  it('gives the shell Detach', () => {
    const html = renderToStaticMarkup(
      <ManifestBar {...bar} onAskDetach={noop} />,
    )
    expect(html).toContain('Kestrel crew')
    expect(html).toContain('Detach')
  })

  it('shows a note under the bar, hidden while confirming', () => {
    const note = 'Edited by its author'
    expect(
      renderToStaticMarkup(
        <ManifestBar {...bar} note={note} onAskDetach={noop} />,
      ),
    ).toContain(note)
    expect(
      renderToStaticMarkup(
        <ManifestBar {...bar} note={note} confirming onAskDetach={noop} />,
      ),
    ).not.toContain(note)
  })

  it('gives a controller no Detach', () => {
    expect(renderToStaticMarkup(<ManifestBar {...bar} />)).not.toContain(
      'Detach',
    )
  })

  it('asks before detaching, and says the manifest is kept', () => {
    const html = renderToStaticMarkup(
      <ManifestBar {...bar} confirming onAskDetach={noop} />,
    )
    expect(html).toContain(
      'Controllers added through this manifest will lose access to Halcyon Anchor',
    )
    expect(html).toContain('manifest will be kept')
    // Confirmed by holding, and backed out of with the ×
    expect(html).toContain('Press and hold to continue')
    expect(html).toContain('aria-label="Cancel"')
  })
})
