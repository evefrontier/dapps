import type {
  EntityData,
  EntityPowerModule,
  GridSummary,
} from '@evefrontier/dapp-kit'

export const powerModule = (
  overrides: Partial<EntityPowerModule> = {},
): EntityPowerModule => ({
  desiredOnline: true,
  activeDraw: '1000',
  powerReq: '1000',
  drawKind: 'Firm',
  priority: '0',
  lineLoss: '0',
  ...overrides,
})

/**
 * A grid that is on with plenty of fuel and a 15 MW generator, laid out in
 * two sections. Section 2 also holds a component with no breaker; the grid
 * holds one module that is in no section.
 */
export function entity(overrides: Partial<EntityData> = {}): EntityData {
  return {
    id: '0xe',
    version: 1,
    key: { id: '1000000070926', tenant: 'test' },
    accessCapId: '0xcap',
    inFlight: false,
    metadata: null,
    identity: null,
    powerGrid: {
      on: true,
      fuelQuantity: '10000000',
      fuelCapacity: '10000000',
      capacityMw: '150000',
      lastSettledMs: '0',
      fuelImpulse: '0',
      fuelContainmentBurden: '0',
      modules: {
        '1000000000010': powerModule(),
        '1000000000011': powerModule({
          drawKind: 'Elastic',
          powerReq: '120000',
          activeDraw: '50000',
        }),
        '1000000000012': powerModule({ desiredOnline: false, activeDraw: '0' }),
        '1000000000099': powerModule({ activeDraw: '0', powerReq: '0' }),
      },
      generators: {
        '1000000000001': {
          online: true,
          maxOutputMw: '150000',
          containmentReduction: '100000',
          baseFuelRate: '10000',
        },
      },
      fuelSources: { '1000000000002': '10000000' },
    },
    layout: {
      shellId: null,
      sections: [
        {
          id: '1000000000100',
          moduleIds: ['1000000000001', '1000000000002', '1000000000010'],
        },
        {
          id: '1000000000200',
          moduleIds: ['1000000000011', '1000000000012', '1000000000050'],
        },
      ],
    },
    inventories: [
      {
        componentId: '1000000000012',
        name: null,
        typeId: '98662',
        capacity: '100000',
        used: '0',
        items: [],
      },
    ],
    genericModules: [
      { componentId: '1000000000010', name: null, typeId: '95315' },
      { componentId: '1000000000011', name: null, typeId: '95352' },
    ],
    controllers: null,
    manifestId: null,
    components: [
      {
        id: '1000000000050',
        name: null,
        kind: 'shell::Hatch',
        type: '0x1::component::Component<0x1::shell::Hatch>',
        json: {},
      },
    ],
    adminActions: [],
    ownerActions: [],
    actions: [],
    ...overrides,
  }
}

export const fuelSummary = (
  overrides: Partial<GridSummary> = {},
): GridSummary =>
  ({
    status: 'online',
    reason: null,
    outputMw: 150000n,
    drawMw: 30000n,
    headroomMw: 120000n,
    fuelFraction: 0.5,
    fuelNow: 5000000n,
    fuelSettled: 5000000n,
    fuelCapacity: 10000000n,
    msUntilEmpty: 2 * 3600000,
    // 40 kg/h at 3 MW
    fuelBurnPerHour: 400000n,
    fuelUnit: 'kg',
    burnImpulse: 900000n,
    ...overrides,
  }) as unknown as GridSummary
