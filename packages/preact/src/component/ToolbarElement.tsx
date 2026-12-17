import { ContentGenerator } from '../common/render-hook'
import { ContentContainer } from '../content-inject/ContentContainer'
import { mergeContentInjectors } from '../options-manip'
import { ToolbarElementInfo, ToolbarElementInput } from '../toolbar-struct'
import { memoize } from '../util/memoize'
import { BaseComponent } from '../vdom-util'

export interface ToolbarElementProps {
  name: string
  content: ToolbarElementInput // the element's own, from toolbarElements
}

/*
A custom toolbar element. Its own content wins over the top-level toolbarElementContent, and a
UI-framework slot/template for toolbarElementContent beats both (see ContentInjector)
*/
export class ToolbarElement extends BaseComponent<ToolbarElementProps> {
  private buildContentGenerator = memoize(buildContentGenerator)

  render() {
    const { props } = this
    const { options } = this.context

    return (
      <ContentContainer<ToolbarElementInfo>
        tag='span'
        style={{ display: 'contents' }}
        renderProps={{ name: props.name }}
        generatorName='toolbarElementContent'
        customGenerator={this.buildContentGenerator(options.toolbarElementContent, props.content)}
      />
    )
  }
}

function buildContentGenerator(
  topLevelContent: ContentGenerator<ToolbarElementInfo> | undefined,
  ownContent: ToolbarElementInput,
): ContentGenerator<ToolbarElementInfo> | undefined {
  // a static `true` only declares the element, so the top-level one draws it
  return ownContent === true
    ? topLevelContent
    : mergeContentInjectors(topLevelContent, ownContent)
}
