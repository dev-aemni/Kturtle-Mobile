export interface TurtleExample {
  id: string;
  name: string;
  code: string;
}

export const TURTLE_EXAMPLES: TurtleExample[] = [
  {
    id: 'flower',
    name: 'flower',
    code: `reset
canvascolor 255, 55, 140
pencolor 160, 0, 255
penwidth 3

repeat 8 {
  repeat 4 {
    forward 20
    turnright 30
  }
  repeat 7 {
    forward 10
    turnright 15
  }
  repeat 9 {
    forward 3
    turnright 10
  }
}

go 145, 145
direction 0`,
  },
  {
    id: 'square',
    name: 'square',
    code: `reset
penwidth 2
pencolor 0, 120, 215

repeat 4 {
  forward 100
  turnright 90
}`,
  },
  {
    id: 'spiral',
    name: 'spiral',
    code: `reset
canvascolor 245, 248, 252
penwidth 2

for $x = 1 to 100 {
  pencolor $x * 2, 80, 255 - $x * 2
  forward $x * 2.2
  turnright 62
}`,
  },
  {
    id: 'spirograph',
    name: 'spirograph',
    code: `reset
canvascolor 18, 24, 34
penwidth 1.5

for $i = 0 to 35 {
  $r = 120 + round(120 * sin($i * 10))
  $g = 120 + round(120 * sin($i * 10 + 120))
  $b = 120 + round(120 * sin($i * 10 + 240))
  pencolor $r, $g, $b
  go 200, 200
  direction $i * 10
  polygon 6, 95
}`,
  },
  {
    id: 'star',
    name: 'star',
    code: `reset
canvascolor 15, 23, 42
pencolor 250, 204, 21
penwidth 3

go 200, 200
polygon 5, 110, 0, 0.4

pencolor 248, 250, 252
penwidth 1.5
polygon 12, 140, 15, 0.65`,
  },
  {
    id: 'tree',
    name: 'tree',
    code: `reset
canvassize 400, 400
canvascolor 250, 252, 255
pencolor 46, 125, 50
penwidth 2

learn branch $len {
  if $len < 10 {
    return
  }
  forward $len
  turnleft 28
  branch $len * 0.72
  turnright 56
  branch $len * 0.72
  turnleft 28
  backward $len
}

go 200, 340
direction 0
branch 72`,
  },
  {
    id: 'snowflake',
    name: 'snowflake',
    code: `reset
canvascolor 240, 249, 255
pencolor 2, 132, 199
penwidth 1.5

learn koch $len, $depth {
  if $depth == 0 {
    forward $len
    return
  }
  $part = $len / 3
  koch $part, $depth - 1
  turnleft 60
  koch $part, $depth - 1
  turnright 120
  koch $part, $depth - 1
  turnleft 60
  koch $part, $depth - 1
}

go 100, 255
direction 90
repeat 3 {
  koch 200, 3
  turnright 120
}`,
  },
  {
    id: 'circle',
    name: 'circle',
    code: `reset
pencolor 210, 40, 80
penwidth 2

learn circle $r {
  $step = 2 * pi * $r / 36
  repeat 36 {
    forward $step
    turnright 10
  }
}

repeat 12 {
  circle 48
  turnright 30
}`,
  },
  {
    id: 'shapes',
    name: 'shapes',
    code: `reset
canvascolor 248, 250, 252
penwidth 2

go 70, 80
pencolor 29, 91, 133
rectangle 95, 65

go 280, 112
pencolor 180, 0, 120
ellipse 90, 60

go 120, 280
pencolor 22, 130, 60
polygon 6, 48

go 245, 315
pencolor 200, 90, 10
triangle 95, 80, 75`,
  },
  {
    id: 'house',
    name: 'house',
    code: `reset
canvascolor 224, 242, 254
penwidth 2.5

# Walls
go 115, 195
pencolor 120, 53, 15
rectangle 170, 135

# Roof
go 105, 195
pencolor 185, 28, 28
triangle 190, 125, 125

# Door
go 182, 260
pencolor 67, 56, 202
rectangle 36, 70

# Windows
go 132, 222
pencolor 14, 116, 144
rectangle 36, 36
go 232, 222
rectangle 36, 36

# Sun
go 335, 68
pencolor 234, 179, 8
ellipse 52, 52`,
  },
  {
    id: 'rainbow',
    name: 'rainbow',
    code: `reset
canvascolor 248, 250, 252
penwidth 8

learn arc $r {
  penup
  go 200 - $r, 290
  direction 0
  pendown
  $step = pi * $r / 36
  repeat 36 {
    forward $step
    turnright 5
  }
}

pencolor 239, 68, 68
arc 155
pencolor 249, 115, 22
arc 142
pencolor 234, 179, 8
arc 129
pencolor 34, 197, 94
arc 116
pencolor 59, 130, 246
arc 103
pencolor 139, 92, 246
arc 90`,
  },
  {
    id: 'clock',
    name: 'clock',
    code: `reset
canvascolor 252, 252, 252
penwidth 3
pencolor 35, 38, 41

go 200, 200
ellipse 240, 240

fontsize 13
for $h = 1 to 12 {
  $angle = $h * 30
  $rad = ($angle - 90) * pi / 180
  penup
  go 194 + cos($angle - 90) * 98, 192 + sin($angle - 90) * 98
  direction 0
  print $h
}

# Hour hand
penup
go 200, 200
pendown
penwidth 5
direction 300
forward 58

# Minute hand
penup
go 200, 200
pendown
penwidth 3
pencolor 21, 76, 115
direction 60
forward 84

spritehide`,
  },
  {
    id: 'grid',
    name: 'grid',
    code: `reset
canvascolor 248, 250, 252
penwidth 1.5

for $row = 0 to 5 {
  for $col = 0 to 5 {
    $x = 55 + $col * 50
    $y = 55 + $row * 50
    pencolor $row * 42, $col * 42, 180
    go $x, $y
    rectangle 40, 40
  }
}`,
  },
  {
    id: 'arrow',
    name: 'arrow',
    code: `reset
penwidth 3
pencolor 30, 30, 30

forward 100
turnleft 135
forward 30
backward 30
turnright 270
forward 30
backward 30
turnleft 135`,
  },
];
