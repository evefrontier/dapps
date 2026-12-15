import type { EntityData, EntityRole } from '@evefrontier/dapp-kit'

import { useFlagVariant } from '../../flags'
import ControllersSection from './controllers/ControllersSection'
import DetailsForm from './details/DetailsForm'
import { editableDetails } from './details/details'

/**
 * Settings, for the shell and controllers. The shell edits the name,
 * description and dapp URL and manages who the controllers are; controllers
 * see the controllers list read-only, since editing the details needs the
 * owner cap. An Assembly with no Metadata component has nothing to edit (see
 * {@link editableDetails}), so only the controllers show.
 */
const SettingsTab = ({
  entity,
  role,
}: {
  entity: EntityData
  role: EntityRole
}) => {
  const editWithoutMetadata =
    useFlagVariant('assembly-edit-without-metadata') === 'on'
  const editable = editableDetails(entity.metadata, role, editWithoutMetadata)

  return (
    <div className="settings">
      {editable && (
        <DetailsForm key={entity.id} entity={entity} metadata={editable} />
      )}
      <ControllersSection />
    </div>
  )
}

export default SettingsTab
