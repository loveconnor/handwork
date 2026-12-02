/** A project's folder name, from a path written by any platform. */
export const projectName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() || path;
