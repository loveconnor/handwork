"use client";

import { useEffect, useState } from 'react';
import { Check, ChevronDown, FolderPlus, GitBranch, MessageSquare } from 'honestui/icons';
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuSeparator, MenuGroup, MenuGroupLabel } from '@/components/ui/menu';
import { projectName } from '@/lib/project-name';
import { weaveOf, weftOver } from '@/lib/weave';

/** A few threads of a project's weave, the same ones its cloth comes apart into. */
export function WeaveSwatch({ project, size = 18 }: { project: string; size?: number }) {
  const { draft } = weaveOf(project);
  const threads = 6, cell = 24 / threads;
  return <svg className="handwork-weave" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {Array.from({ length: threads * threads }, (_, i) => {
      const x = i % threads, y = Math.floor(i / threads), weft = weftOver(draft, x, y);
      const long = cell * 0.96, thin = cell * 0.5;
      return <rect key={i} x={(x + 0.5) * cell - (weft ? long : thin) / 2} y={(y + 0.5) * cell - (weft ? thin : long) / 2} width={weft ? long : thin} height={weft ? thin : long} rx={thin / 2} opacity={weft ? 1 : 0.5} />;
    })}
  </svg>;
}

/**
 * The opening line of a new chat. It waits a moment for what it depends on, then
 * stays as it is: a line that rewrites itself while you think is a distraction.
 */
export function HandworkHeadline({ line, ready, page }: {
  line: string;
  /** Everything the line is made from has arrived. */
  ready: boolean;
  /** The page it opens; another page gets a line of its own. */
  page: string;
}) {
  const [shown, setShown] = useState<{ page: string; line: string }>();
  const [waited, setWaited] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(page), 450);
    return () => window.clearTimeout(timer);
  }, [page]);
  const settled = ready || waited === page;
  useEffect(() => {
    if (settled) setShown(current => current?.page === page ? current : { page, line });
  }, [settled, page, line]);
  const text = shown?.page === page ? shown.line : '';
  return <h2 className="handwork-headline" data-size={text.length > 42 ? 'long' : text.length > 30 ? 'mid' : undefined}>
    {/* A space keeps its height while it waits. */}
    {text ? <span key={`${page}${text}`}>{text}</span> : ' '}
  </h2>;
}

/** Where the chat happens, as a tab grown out of the composer's top edge. */
export function HandworkProjectTab({ project, projects, disabled, onChoose, onOpenProject, branch, changes, home, onNewWorktree }: {
  /** The folder the chat is in; empty for a general chat. */
  project: string; projects: string[]; disabled?: boolean;
  onChoose: (project: string) => void; onOpenProject: () => void;
  branch?: string | null; changes?: number;
  /** The project a worktree came from, when the chat is in one. */
  home?: string; onNewWorktree?: () => void;
}) {
  const name = project ? projectName(home || project) : 'No project';
  const listed = project && !home && !projects.includes(project) ? [project, ...projects] : projects;
  return <div className="handwork-place">
    <Menu>
      <MenuTrigger className="handwork-place-tab" disabled={disabled} aria-label={project ? `Working in ${name}. Choose a project` : 'Not in a project. Choose a project'} title={project || 'This chat is outside any project'}>
        <WeaveSwatch project={home || project} />
        <span className="handwork-place-name">{name}</span>
        <ChevronDown aria-hidden className="handwork-place-chevron" />
      </MenuTrigger>
      <MenuPopup align="start" sideOffset={8} className="handwork-headline-menu" aria-label="Work in">
        <MenuItem onClick={() => { if (project) onChoose(''); }}><MessageSquare aria-hidden /><span>No project</span>{!project && <Check aria-hidden className="handwork-header-menu-on" />}</MenuItem>
        {listed.length > 0 && <MenuGroup>
          <MenuGroupLabel>Projects</MenuGroupLabel>
          {listed.map(item => <MenuItem key={item} title={item} onClick={() => { if (item !== project) onChoose(item); }}><WeaveSwatch project={item} /><span className="handwork-new-chat-project">{projectName(item)}</span>{item === project && <Check aria-hidden className="handwork-header-menu-on" />}</MenuItem>)}
        </MenuGroup>}
        <MenuSeparator />
        <MenuItem onClick={onOpenProject}><FolderPlus aria-hidden /><span>Open a folder…</span></MenuItem>
        {onNewWorktree && <MenuItem onClick={onNewWorktree}><GitBranch aria-hidden /><span>New worktree…</span></MenuItem>}
      </MenuPopup>
    </Menu>
    {project && (branch || changes !== undefined) && <div className="handwork-place-meta">
      {branch && <span title={branch}><GitBranch aria-hidden /><span>{branch}</span></span>}
      {changes !== undefined && <span data-changes={changes === 0 ? 'clean' : 'dirty'}>{changes === 0 ? 'No changes' : `${changes} ${changes === 1 ? 'change' : 'changes'}`}</span>}
    </div>}
  </div>;
}
