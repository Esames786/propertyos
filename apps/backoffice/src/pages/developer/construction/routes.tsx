import type { AccessTarget } from '@repo/contracts';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { DevScreen, devRoute } from '../../../prototype/dev-screen';
import { CON_TARGET, Loading, PRJ_TARGET } from './ckit';

/**
 * Gate E.10 (candidate): the seven construction screens at the register's addresses (PRJ-008, CON-001…006),
 * registered once in E.0's `DEVELOPER_AREAS`. Each is wrapped in E.0's `DevScreen`: developer organisations only
 * (the DEV edition; the construction state exists only for them; edition licensing is an open owner decision)
 * and the register's permission: PRJ-008 `projects` + `project.view` (the Projects area; its construction part
 * checks the construction module itself), CON-001…006 `construction` + `construction.view`. A person of a
 * served edition whom the target refuses gets the Gate B access outcome in words (`refusal="outcome"`, as E.2,
 * E.7, E.8 and E.13), never data. Record screens read their own `?record=`; the server answers an id out of
 * scope exactly like one never issued.
 */
const screen = (page: LazyExoticComponent<ComponentType>, target: AccessTarget) => <DevScreen page={page} target={target} refusal="outcome" fallback={<Loading lines={8} />} />;

const Overview = lazy(() => import('./ProjectOverviewPage'));
const Dashboard = lazy(() => import('./DashboardPage'));
const Milestones = lazy(() => import('./MilestonesPage'));
const Updates = lazy(() => import('./UpdatesPage'));
const Editor = lazy(() => import('./UpdateEditorPage'));
const Preview = lazy(() => import('./PreviewPage'));
const Media = lazy(() => import('./MediaTimelinePage'));

/** Route objects built with E.0's `devRoute` (the prototype owns the router types). */
export const routes = [
  devRoute('prj/project-construction-overview', screen(Overview, PRJ_TARGET), (t) => t('construction:overview.title')),
  devRoute('con/construction-dashboard', screen(Dashboard, CON_TARGET), (t) => t('construction:dashboard.title')),
  devRoute('con/milestones', screen(Milestones, CON_TARGET), (t) => t('construction:milestones.title')),
  devRoute('con/construction-update-list', screen(Updates, CON_TARGET), (t) => t('construction:updates.title')),
  devRoute('con/new-update', screen(Editor, CON_TARGET), (t) => t('construction:editor.title')),
  devRoute('con/customer-publication-preview', screen(Preview, CON_TARGET), (t) => t('construction:preview.title')),
  devRoute('con/media-timeline', screen(Media, CON_TARGET), (t) => t('construction:media.title')),
];
