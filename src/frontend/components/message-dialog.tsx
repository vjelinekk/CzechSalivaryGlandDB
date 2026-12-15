import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
} from '@mui/material'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { appTranslationKeys } from '../translations'

interface MessageDialogProps {
    title: appTranslationKeys
    message: appTranslationKeys
    onConfirm: () => void
}

const MessageDialog: React.FC<MessageDialogProps> = ({
    title,
    message,
    onConfirm,
}) => {
    const { t } = useTranslation()

    return (
        <Dialog open>
            <DialogTitle>{t(title)}</DialogTitle>
            <DialogContent>
                <DialogContentText>{t(message)}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={onConfirm}>
                    {t(appTranslationKeys.understand)}
                </Button>
            </DialogActions>
        </Dialog>
    )
}

export default MessageDialog
