import type {Metadata} from 'next';
import './globals.css';
import {Navbar,Footer} from '@/components/layout';
export const metadata:Metadata={title:{default:'Habitat 3D — A new perspective on home',template:'%s | Habitat 3D'},description:'Explore 18 architectural design concepts through interactive 3D walkthroughs and original floor plans.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><body><a className="skip" href="#main">Skip to content</a><Navbar/>{children}<Footer/></body></html>}
