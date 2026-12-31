export class Greeter {
    greet(name: any): string {
        return "Hello " + name.toUpperCase()
    }
}

export const ids = [ 1, 2, ];

const unused = 1;

export interface Shape { area(): number }

async function load(): Promise<void> {}
load();

export default ids;
