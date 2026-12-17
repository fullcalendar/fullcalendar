import { ContentGenerator } from '../common/render-hook'
import { ContentContainer } from '../content-inject/ContentContainer'
import { hasCustomRenderingHandler } from '../content-inject/ContentInjector'
import { mergeContentInjectors } from '../options-manip'
import { ButtonInfo } from '../toolbar-struct'
import { memoize } from '../util/memoize'
import { BaseComponent } from '../vdom-util'

interface IconProps {
  renderProps: ButtonInfo
  className?: string // the button's own iconClass
  contentGenerator?: ContentGenerator<ButtonInfo> // the button's own iconContent
}

export class ButtonIcon extends BaseComponent<IconProps> {
  private mergeContentGenerators = memoize(mergeContentInjectors)

  render() {
    const { props } = this
    const { options } = this.context
    const { contentGenerator, className } = props

    /*
    The button's own iconContent, then its own iconClass, then the top-level buttonIconContent.
    A UI-framework slot/template for buttonIconContent beats all of them (see ContentInjector)
    */
    if (
      contentGenerator ||
      hasCustomRenderingHandler('buttonIconContent', options) ||
      (!className && options.buttonIconContent != null)
    ) {
      // TODO: somehow give className to the svg?
      return (
        <ContentContainer<ButtonInfo>
          tag='span'
          style={{ display: 'contents' }}
          attrs={{ 'aria-hidden': true }}
          renderProps={props.renderProps}
          generatorName='buttonIconContent'
          customGenerator={this.mergeContentGenerators(options.buttonIconContent, contentGenerator)}
        />
      )
    }

    if (className) {
      return (
        <span
          aria-hidden
          className={className}
        />
      )
    }
  }
}
