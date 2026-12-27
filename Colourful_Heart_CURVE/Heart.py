import turtle
import math
import random

screen = turtle.Screen()
screen.bgcolor("black")

t = turtle.Turtle()
t.speed(0)
t.hideturtle()
t.pensize(1)

colors = [
    "red", "orange", "yellow", "lime",
    "blue", "green", "pink", "cyan", "magenta"
]

# ---------------- HEART POINTS ----------------

# First make many points
points = []

for i in range(1000):

    angle = i * (math.pi * 2) / 1000

    x = 16 * (math.sin(angle) ** 3)
    y = (
        13 * math.cos(angle)
        - 5 * math.cos(2 * angle)
        - 2 * math.cos(3 * angle)
    )

    points.append((x * 16, y * 16))


# ---------------- EVENLY SPACED POINTS ----------------

# Calculate distance between points
distances = [0]

for i in range(1, len(points)):
    x1, y1 = points[i - 1]
    x2, y2 = points[i]

    distance = math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)

    distances.append(distances[-1] + distance)


# Number of lines/stars
number_of_points = 120

total_distance = distances[-1]
step = total_distance / number_of_points

even_points = []

for i in range(number_of_points):

    target = i * step

    for j in range(1, len(distances)):

        if distances[j] >= target:

            even_points.append(points[j])
            break


# ---------------- DRAW ----------------

previous_point = None

for x, y in even_points:

    # Random colour
    t.color(random.choice(colors))

    # Center → Heart tip
    t.penup()
    t.goto(0, 0)

    t.pendown()
    t.goto(x, y)

    # Star at the tip
    for _ in range(8):
        t.forward(5)
        t.backward(5)
        t.right(45)

    # Connect to previous point
    if previous_point is not None:

        t.penup()
        t.goto(previous_point)

        t.pendown()
        t.goto(x, y)

    previous_point = (x, y)


# Close the heart
t.penup()
t.goto(previous_point)
t.pendown()
t.goto(even_points[0])

turtle.done()