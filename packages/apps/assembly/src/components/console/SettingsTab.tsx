import {
  canManage,
  type EntityData,
  type EntityRole,
} from '@evefrontier/dapp-kit'

import { useFlagVariant } from '../../flags'
import AccessTab from './AccessTab'
import DetailsForm from './DetailsForm'
import { editableDetails } from './details'

/**
 * Settings, for the shell and controllers: edit the name, description and dapp
 * URL, and manage who the controllers are. An Assembly with no Metadata
 * component has nothing to edit (see {@link editableDetails}), so only the
 * controllers show.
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
  const editable = editableDetails(
    entity.metadata,
    canManage(role),
    editWithoutMetadata,
  )

  return (
    <div className="settings">
      {editable && (
        <DetailsForm key={entity.id} entity={entity} metadata={editable} />
      )}
      <AccessTab />
    </div>
  )
}

export default SettingsTab
