// A ring that turns forever; the same artwork as the BrighterScript StatusPanel spinner.
export function Spinner(props: { translation?: [number, number] }) {
    return (
        <busySpinner
            translation={props.translation ?? [-48, -48]}
            clockwise
            spinInterval={1}
            control="start"
            uri="pkg:/images/spinner.png"
        />
    );
}
