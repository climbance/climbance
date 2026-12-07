import 'katex/dist/katex.min.css'
import { Children, isValidElement, type ReactNode } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import { Link } from 'react-router'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'

import { anchor } from '@climb/core'

import { lessonPath } from '@/knowledge/paths'
import { CodeFence, ProseLink, ProseTable } from '@/components/Markdown'

// a lesson's Markdown: its `lesson:` links stay in the app, and each heading
// carries the anchor a link names, as the core reads them. `onLesson` opens a
// linked lesson in place, where leaving the page would end a queue. `under`
// sets the headings a level lower, for a lesson under its own title
export function LessonText({
  module,
  text,
  onLesson,
  under = false,
}: {
  module: string
  text: string
  onLesson?: (slug: string, part: string) => void
  under?: boolean
}) {
  const H2 = under ? 'h3' : 'h2'
  const H3 = under ? 'h4' : 'h3'
  return (
    <div className="prose max-w-measure [&_p]:max-w-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        urlTransform={(url, key) => key === 'href' && url.startsWith('lesson:') ? url : defaultUrlTransform(url)}
        components={{
          pre: (props) => <CodeFence {...props} highlightPython />,
          table: ProseTable,
          h2: ({ children }) => <H2 id={anchor(plain(children))}>{children}</H2>,
          h3: ({ children }) => <H3 id={anchor(plain(children))}>{children}</H3>,
          a: ({ href = '', children }) => {
            if (!href.startsWith('lesson:')) return <ProseLink href={href}>{children}</ProseLink>
            const [slug, part = ''] = href.slice('lesson:'.length).split('#')
            if (onLesson)
              return (
                <a
                  href={lessonPath(module, slug, part)}
                  onClick={(e) => {
                    e.preventDefault()
                    onLesson(slug, part)
                  }}
                >
                  {children}
                </a>
              )
            return <Link to={lessonPath(module, slug, part)}>{children}</Link>
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}

function plain(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      typeof child === 'string' || typeof child === 'number'
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? plain(child.props.children)
          : '',
    )
    .join('')
}
