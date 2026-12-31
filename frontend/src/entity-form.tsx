import { type FormEvent } from 'react'
import { api } from './api'
import { type Space } from './model'
import { Modal, form, useAction, Submit, refreshAll } from './ui'

export function EntityForm({
  close,
  space,
  entity,
  created,
}: {
  close: () => void
  space?: Space
  entity?: Space
  created?: (w: Space) => void
}) {
  const a = useAction()
  const noun = space ? 'dự án' : 'không gian'
  function submit(e: FormEvent<HTMLFormElement>) {
    const { name, description } = form(e)
    a.run(async () => {
      if (!name.trim()) throw Error('Hãy nhập tên ' + noun + '.')
      const url = space
        ? entity
          ? '/projects/' + entity.id
          : '/workspaces/' + space.id + '/projects'
        : '/workspaces' + (entity ? '/' + entity.id : '')
      const result = await api<Space>(url, entity ? 'PUT' : 'POST', {
        name: name.trim(),
        description: description.trim() || null,
      })
      await refreshAll()
      created?.(result)
      close()
    })
  }
  return (
    <Modal title={(entity ? 'Chỉnh sửa ' : 'Tạo ') + noun} close={close}>
      <form onSubmit={submit}>
        <label>
          Tên {noun}
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={entity?.name}
            placeholder={space ? 'Ví dụ, Website mùa hè' : 'Ví dụ, Studio Thiết kế'}
          />
        </label>
        <label>
          Mô tả
          <textarea
            name="description"
            maxLength={space ? 2000 : 1000}
            defaultValue={entity?.description ?? ''}
            placeholder="Mục tiêu và cách cả nhóm làm việc…"
            rows={4}
          />
        </label>
        {a.problem}
        <div className="actions">
          <button type="button" className="soft" onClick={close}>
            Hủy
          </button>
          <Submit busy={a.busy}>{entity ? 'Lưu thay đổi' : 'Tạo ' + noun}</Submit>
        </div>
      </form>
    </Modal>
  )
}
