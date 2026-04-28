'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

// ✅ Proper Type
type Props = {
  open: boolean
  setOpen: (v: boolean) => void
  onSuccess: () => void
}

export default function CreateKitchenDialog({
  open,
  setOpen,
  onSuccess,
}: Props) {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)

  const handleCreate = async () => {
    if (!name.trim()) {
      return toast.error('Kitchen name required')
    }

    setLoading(true)
    const toastId = toast.loading('Creating kitchen...')

    const { error } = await supabase.rpc('create_tenant', {
      p_name: name,
    })

    if (error) {
      setLoading(false)

      if (error.message.includes('already')) {
        return toast.error('Kitchen name already exists', { id: toastId })
      }

      return toast.error(error.message, { id: toastId })
    }

    toast.success('Kitchen created!', { id: toastId })

    setName('')
    setOpen(false)
    setLoading(false)

    onSuccess()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Kitchen</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Kitchen Name</Label>
            <Input
              placeholder="Tasty Bites"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <Button onClick={handleCreate} disabled={loading} className="w-full">
            {loading ? 'Creating...' : 'Create Kitchen'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}