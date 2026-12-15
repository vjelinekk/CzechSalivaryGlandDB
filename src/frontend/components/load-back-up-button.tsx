import React from 'react'
import { useTranslation } from 'react-i18next'
import { appTranslationKeys } from '../translations'
import RestoreBackupDialog from './restore-backup-dialog'

const LoadBackUpButton: React.FC = () => {
    const { t } = useTranslation()
    const [openLoadBackUpDialog, setOpenLoadBackUpDialog] =
        React.useState(false)

    return (
        <>
            <button onClick={() => setOpenLoadBackUpDialog(true)}>
                <img id="import" src="../img/restore.png" className="icon" />
                {t(appTranslationKeys.restoreDatabase)}
            </button>
            <RestoreBackupDialog
                open={openLoadBackUpDialog}
                onClose={() => setOpenLoadBackUpDialog(false)}
            />
        </>
    )
}

export default LoadBackUpButton
