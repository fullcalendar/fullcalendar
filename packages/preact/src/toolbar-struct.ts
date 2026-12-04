import { ClassNameGenerator, ContentGenerator, DidMountHandler, WillUnmountHandler } from './common/render-hook'

export interface ToolbarModel {
  sectionWidgets: {
    start: ToolbarWidget[][]
    center: ToolbarWidget[][]
    end: ToolbarWidget[][]
  }
  viewsWithButtons: string[]
  hasTitle: boolean
}

/*
How the toolbar's sections are arranged (the `toolbarLayout` option). 'menu' is reserved for a later
release.
*/
export type ToolbarLayout = 'wrap' | 'none'

export interface ToolbarInfo {
  borderlessX: boolean
  borderlessTop: boolean
  borderlessBottom: boolean
  layout: ToolbarLayout
  // TODO: isSticky
}

export interface ToolbarSectionInfo {
  name: string
  layout: ToolbarLayout
}

// Button / Toolbar
// -------------------------------------------------------------------------------------------------

export interface ButtonGroupInfo {
  hasSelection: boolean
}

export interface ButtonInfo {
  name: string
  text: string
  isPrimary: boolean
  isSelected: boolean
  isDisabled: boolean
  isIconOnly: boolean
  buttonGroup: ButtonGroupInfo | null
}

export type ButtonDisplay = 'auto' | 'icon' | 'text' | 'icon-text' | 'text-icon'

export interface ButtonInput {
  didMount?: DidMountHandler<ButtonInfo>
  willUnmount?: WillUnmountHandler<ButtonInfo>
  click?: (ev: MouseEvent) => void
  hint?: string | ((viewOrCurrentUnitText: string, viewOrCurrentUnit: string) => string)
  class?: ClassNameGenerator<ButtonInfo>
  className?: ClassNameGenerator<ButtonInfo>
  display?: ButtonDisplay
  iconClass?: string | undefined,
  iconContent?: ContentGenerator<ButtonInfo>,
  text?: string
  isPrimary?: boolean
}

// Info for internal rendering
export interface ToolbarWidget {
  name: string
  isView?: boolean
  customElement?: ToolbarElementInput
  buttonText?: string
  buttonHint?: string | ((currentUnit: string) => string)
  buttonDisplay?: ButtonDisplay
  buttonIconClass?: string | undefined
  buttonIconContent?: ContentGenerator<ButtonInfo>,
  buttonClick?: (ev: MouseEvent) => void
  buttonIsPrimary?: boolean
  buttonClass?: ClassNameGenerator<ButtonInfo>
  buttonDidMount?: DidMountHandler<ButtonInfo>
  buttonWillUnmount?: WillUnmountHandler<ButtonInfo>
}

export interface ToolbarInput {
  left?: string
  center?: string
  right?: string
  start?: string
  end?: string
}

// Custom Elements
// -------------------------------------------------------------------------------------------------

export interface ToolbarElementInfo {
  name: string
}

// `true` declares an element drawn by the top-level toolbarElementContent
export type ToolbarElementInput = ContentGenerator<ToolbarElementInfo> | true
