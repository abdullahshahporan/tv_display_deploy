/** Modules use the same identifiers as Staff Management and dashboard menus. */
export function adminRouteAllowed(path: string, method: string, menus: string[]): boolean {
  if (path.startsWith('/api/auth/') && !path.startsWith('/api/auth/recovery')) return true;
  if (path.startsWith('/api/data/') && ['GET', 'HEAD'].includes(method)) return true;
  if (path === '/api/notifications' && ['GET', 'PATCH'].includes(method)) return true;
  const resource = path.split('/')[2];
  const routeMenus: Record<string, string[]> = {
    teachers: method === 'GET' ? ['faculty-info', 'course-allocation', 'class-routine'] : ['faculty-info'],
    students: path.includes('/cr') ? ['cr-management'] : ['add-student'],
    staffs: ['staff-management'],
    courses: method === 'GET' ? ['course-info', 'course-allocation', 'class-routine'] : ['course-info'],
    'course-offerings': method === 'GET' ? ['course-allocation', 'class-routine'] : ['course-allocation'],
    rooms: method === 'GET' ? ['room-info', 'class-routine'] : ['room-info'], 'geo-room-locations': ['room-info'],
    'routine-generator': ['class-routine'], 'routine-slots': ['class-routine'],
    // Every CSV/DOCX import modal parses through /api/upload.
    upload: ['class-routine', 'faculty-info', 'course-info', 'course-allocation', 'room-info', 'add-student'],
    'optional-course-assignments': ['optional-courses'], 'term-upgrades': ['term-upgrade'],
    'cr-room-requests': ['schedule'], schedule: ['schedule'],
    'cms-data': path.startsWith('/api/cms-data/cms_tv_') ? ['tv-display'] : ['website-cms'],
    'tv-display': ['tv-display'],
  };
  return (routeMenus[resource] ?? []).some(menu => menus.includes(menu));
}
