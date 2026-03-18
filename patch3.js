const fs = require('fs');
const file = 'frontend/src/components/layout/SecondaryHeader.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace("export function SecondaryHeader() {\n    const pathname = usePathname()\n    const isCollapsed = useSidebarStore((state) => state.isCollapsed)\n    const router = useRouter()\n    const searchParams = useSearchParams()", `
export function SecondaryHeaderContent() {
    const pathname = usePathname()
    const isCollapsed = useSidebarStore((state) => state.isCollapsed)
    const router = useRouter()
    const searchParams = useSearchParams()
`);

content = content.replace("export function SecondaryHeaderContent() {", "function SecondaryHeaderContent() {");

content = content + `

import { Suspense } from 'react';
export function SecondaryHeader() {
    return (
        <Suspense fallback={null}>
            <SecondaryHeaderContent />
        </Suspense>
    );
}
`;

fs.writeFileSync(file, content);
