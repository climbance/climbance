import { Pager } from 'climbance'

export const FirstPage = () => <Pager page={1} pages={6} onPage={() => {}} />

export const MiddlePage = () => <Pager page={3} pages={6} onPage={() => {}} />

export const LastPage = () => <Pager page={6} pages={6} onPage={() => {}} />
