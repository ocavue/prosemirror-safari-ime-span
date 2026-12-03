// @vitest-environment jsdom

import { schema } from 'prosemirror-schema-basic'
import { EditorState, TextSelection, type Plugin } from 'prosemirror-state'
import { DecorationSet, EditorView } from 'prosemirror-view'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const SAFARI_VENDOR = 'Apple Computer, Inc.'
const CHROME_VENDOR = 'Google Inc.'

async function importPlugin(vendor: string): Promise<Plugin> {
  vi.resetModules()
  vi.spyOn(navigator, 'vendor', 'get').mockReturnValue(vendor)
  const { imeSpan } = await import('./index')
  return imeSpan
}

function createView(plugin: Plugin): EditorView {
  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, [schema.text('hello')]),
    schema.node('paragraph', null, [schema.text('world')]),
  ])
  const state = EditorState.create({ doc, plugins: [plugin] })
  const place = document.createElement('div')
  document.body.append(place)
  return new EditorView(place, { state })
}

function getDecorations(plugin: Plugin, view: EditorView) {
  const set = plugin.props.decorations?.call(plugin, view.state)
  return set instanceof DecorationSet ? set.find() : []
}

function compose(
  view: EditorView,
  type: 'compositionstart' | 'compositionend',
) {
  view.dom.dispatchEvent(new CompositionEvent(type, { bubbles: true }))
}

function setSelection(view: EditorView, from: number, to: number = from) {
  const { state } = view
  view.dispatch(
    state.tr.setSelection(TextSelection.create(state.doc, from, to)),
  )
}

let view: EditorView | undefined

beforeEach(() => {
  view = undefined
})

afterEach(() => {
  if (view) {
    compose(view, 'compositionend')
    view.destroy()
  }
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('imeSpan in Safari', () => {
  it('adds no decoration outside a composition', async () => {
    const plugin = await importPlugin(SAFARI_VENDOR)
    view = createView(plugin)
    setSelection(view, 3)

    expect(getDecorations(plugin, view)).toEqual([])
  })

  it('adds a widget at the selection end during a composition', async () => {
    const plugin = await importPlugin(SAFARI_VENDOR)
    view = createView(plugin)
    setSelection(view, 2, 4)
    compose(view, 'compositionstart')

    const decorations = getDecorations(plugin, view)
    expect(decorations).toHaveLength(1)
    expect(decorations[0].from).toBe(4)
    expect(decorations[0].to).toBe(4)
    expect(decorations[0].spec).toMatchObject({
      ignoreSelection: true,
      key: 'safari-ime-span',
    })
  })

  it('removes the widget after the composition ends', async () => {
    const plugin = await importPlugin(SAFARI_VENDOR)
    view = createView(plugin)
    setSelection(view, 3)
    compose(view, 'compositionstart')
    expect(getDecorations(plugin, view)).toHaveLength(1)

    compose(view, 'compositionend')
    expect(getDecorations(plugin, view)).toEqual([])
  })

  it('adds no decoration when the selection spans two textblocks', async () => {
    const plugin = await importPlugin(SAFARI_VENDOR)
    view = createView(plugin)
    compose(view, 'compositionstart')
    setSelection(view, 3, 10)

    expect(getDecorations(plugin, view)).toEqual([])
  })

  it('renders the widget as an empty span', async () => {
    const plugin = await importPlugin(SAFARI_VENDOR)
    view = createView(plugin)
    setSelection(view, 3)
    compose(view, 'compositionstart')

    // Forces the view to redraw with the new decorations.
    view.updateState(view.state)

    const spans = view.dom.querySelectorAll('span.ProseMirror-safari-ime-span')
    expect(spans).toHaveLength(1)
    expect(spans[0].textContent).toBe('')
  })
})

describe('imeSpan in other browsers', () => {
  it('has no props', async () => {
    const plugin = await importPlugin(CHROME_VENDOR)

    expect(plugin.props).toEqual({})
  })

  it('adds no decoration during a composition', async () => {
    const plugin = await importPlugin(CHROME_VENDOR)
    view = createView(plugin)
    setSelection(view, 3)
    compose(view, 'compositionstart')

    expect(getDecorations(plugin, view)).toEqual([])
    expect(
      view.dom.querySelector('span.ProseMirror-safari-ime-span'),
    ).toBeNull()
  })
})
